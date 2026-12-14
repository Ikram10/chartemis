/**
 * cTrader CSV import (design-direction §2.5; format from Ikram's real export, 19 Nov 2026; only the
 * headers are known, no real rows are in the repo). Phase 4A: moved from the lab's `import-data.ts`,
 * on the user's own instruments and time zone.
 *
 * - One row per closing deal; partial closes share a Position ID, so a trade = one Position ID.
 * - De-dupe key = Position ID + close instant (UTC) + Volume, close by close: a re-export with a new
 *   close of a trade already in adds that close to the trade, never a second trade (19 Nov 2026).
 * - Times are cTrader server time (Eastern European Time, UTC+2/+3), shown in the user's zone. A
 *   server time inside a skipped DST hour is bad data: the row is left out and listed.
 * - "Stop loss" is the stop when that part closed, not the initial stop: a trade whose file stops sit
 *   at or past entry, or differ between its closes, needs its initial stop (Ikram, 19 Nov 2026).
 * - A part still open is held until the position is fully closed (Ikram, 19 Nov 2026).
 * - One bad row never sinks a file: row problems are listed, and the bad row's whole position is
 *   left out (blocked) so a part never imports as a whole trade. Only a file that can't be read throws.
 */

import type { Instrument } from "../settings/types";
import { parseWallTime, toWallTime } from "../time/zones";
import { validVolume } from "./contract";

export const CTRADER_COLUMNS = [
  "Position ID",
  "Symbol",
  "Side",
  "Volume",
  "Open time",
  "Open price",
  "Close time",
  "Close price",
  "Profit",
  "Commission",
  "Swap",
  "Net profit",
  "Stop loss",
  "Take profit",
  "Exit reason",
  "Opened via",
  "EA",
  "Platform",
] as const;

export type CtraderColumn = (typeof CTRADER_COLUMNS)[number];

/** Where each file column goes, for the mapping step. */
export const COLUMN_MAPPING: readonly { readonly column: CtraderColumn; readonly field: string }[] = [
  { column: "Position ID", field: "Trade (partials share it) · de-dupe key" },
  { column: "Symbol", field: "Pair (.raw suffix dropped)" },
  { column: "Side", field: "Direction" },
  { column: "Volume", field: "Lots closed · de-dupe key" },
  { column: "Open time", field: "Entry time (server time → your time zone)" },
  { column: "Open price", field: "Entry price" },
  { column: "Close time", field: "Exit time (server time → your time zone) · de-dupe key" },
  { column: "Close price", field: "Exit price" },
  { column: "Profit", field: "Gross P&L of this close" },
  { column: "Commission", field: "Commission" },
  { column: "Swap", field: "Swap" },
  { column: "Net profit", field: "Checked against Profit + Commission + Swap" },
  { column: "Stop loss", field: "Stop at this close (initial stop if never moved)" },
  { column: "Take profit", field: "Target" },
  { column: "Exit reason", field: "Not used" },
  { column: "Opened via", field: "Not used" },
  { column: "EA", field: "Not used" },
  { column: "Platform", field: "Not used" },
];

/** cTrader server time zone (EET with EU daylight saving). */
export const CTRADER_SERVER_ZONE = "Europe/Athens";

export interface CtraderOptions {
  /** The zone the file's times are written in (cTrader server time by default). */
  readonly serverZone?: string;
  /** The user's time zone, for the wall times shown. */
  readonly userZone: string;
  /** The user's instruments; a symbol matches one by symbol, with a `.raw` suffix dropped. */
  readonly instruments: readonly Pick<Instrument, "symbol" | "sizeStep">[];
}

export interface ExportRow {
  /** Line number in the file (the header is line 1). */
  readonly line: number;
  readonly positionId: string;
  /** The user's instrument symbol. */
  readonly symbol: string;
  readonly side: "Buy" | "Sell";
  /** Lots closed. */
  readonly volume: number;
  readonly openAt: Date;
  readonly closeAt: Date;
  /** Wall time in the user's zone, "YYYY-MM-DDTHH:MM:SS". */
  readonly openWall: string;
  readonly closeWall: string;
  readonly openPrice: number;
  readonly closePrice: number;
  /** Signed, as in the file. */
  readonly profit: number;
  /** Signed, as in the file (a charge is negative). */
  readonly commission: number;
  /** Signed, as in the file (a charge is negative). */
  readonly swap: number;
  readonly net: number;
  readonly stop: number | null;
  readonly target: number | null;
  /** De-dupe key: Position ID + close instant + volume. */
  readonly key: string;
}

export type RowProblemKind =
  | "unknown-symbol"
  | "ambiguous-symbol"
  | "bad-row"
  | "skipped-time"
  /** A server time a DST fall-back repeated: it can't be placed to the hour. */
  | "ambiguous-time"
  | "bad-time"
  | "bad-side"
  | "bad-volume"
  | "bad-number"
  | "no-position-id"
  /** The same close twice in one file (same de-dupe key): the copy is left out; the position is not blocked. */
  | "duplicate-row"
  /** A position's closes disagree on pair, side, open time or open price. */
  | "closes-disagree"
  /** More lots closed than the open-positions list says were opened. */
  | "closed-more-than-opened";

/** Problems that block their whole position: every kind but an exact duplicate row. */
export const blocksPosition = (p: Pick<RowProblem, "kind">) => p.kind !== "duplicate-row";

export interface RowProblem {
  readonly line: number;
  readonly positionId: string;
  readonly kind: RowProblemKind;
  readonly message: string;
}

export interface ParsedExport {
  readonly rows: readonly ExportRow[];
  /** Rows left out, each with its reason. */
  readonly problems: readonly RowProblem[];
}

/** Split one CSV line (RFC 4180: quoted fields may hold commas; "" is a quote). */
function readLine(line: string) {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  let ended = false;
  let invalid = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        ended = true;
      } else cur += ch;
    } else if (ch === '"') {
      if (cur.trim() || ended) invalid = true;
      quoted = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
      ended = false;
    } else {
      if (ended && ch.trim()) invalid = true;
      cur += ch;
    }
  }
  out.push(cur);
  return { fields: out, invalid: invalid || quoted };
}

export function splitCsvLine(line: string): string[] {
  return readLine(line).fields;
}

const symbolKey = (s: string) => s.trim().replace(/\.raw$/i, "").replace("/", "").toUpperCase();
const decimal = (s: string) => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;

/** Parse a cTrader export. Throws only when the file can't be read (no header, missing columns). */
export function parseExport(text: string, options: CtraderOptions): ParsedExport {
  const serverZone = options.serverZone ?? CTRADER_SERVER_ZONE;
  const [header, ...lines] = text.replace(/^﻿/, "").trim().split(/\r?\n/);
  if (!header) throw new Error("The file is empty");
  const parsedHeader = readLine(header);
  if (parsedHeader.invalid) throw new Error("Invalid CSV header");
  const cols = parsedHeader.fields.map((c) => c.trim());
  const missing = CTRADER_COLUMNS.filter((c) => !cols.includes(c));
  if (missing.length) throw new Error(`Missing columns: ${missing.join(", ")}`);
  const repeated = CTRADER_COLUMNS.filter((c) => cols.indexOf(c) !== cols.lastIndexOf(c));
  if (repeated.length) throw new Error(`Duplicate columns: ${repeated.join(", ")}`);
  const bySymbol = new Map<string, CtraderOptions["instruments"][number] | null>();
  for (const instrument of options.instruments) {
    const key = symbolKey(instrument.symbol);
    if (key) bySymbol.set(key, bySymbol.has(key) ? null : instrument);
  }

  const rows: ExportRow[] = [];
  const problems: RowProblem[] = [];
  const seen = new Map<string, ExportRow>();
  lines.forEach((text, i) => {
    if (!text.trim()) return;
    const line = i + 2;
    const { fields: c, invalid } = readLine(text);
    const at = (name: CtraderColumn) => (c[cols.indexOf(name)] ?? "").trim();
    const positionId = at("Position ID");
    const problem = (kind: RowProblemKind, message: string) => problems.push({ line, positionId, kind, message });

    if (!positionId) return problem("no-position-id", "The row has no Position ID");
    if (invalid || c.length !== cols.length) return problem("bad-row", "Check CSV quoting and column count");
    const instrument = bySymbol.get(symbolKey(at("Symbol")));
    if (instrument === null) return problem("ambiguous-symbol", `"${at("Symbol")}" matches multiple instruments`);
    if (!instrument) return problem("unknown-symbol", `"${at("Symbol")}" is not one of your instruments`);
    const { symbol, sizeStep } = instrument;
    const side = at("Side").toLowerCase();
    if (side !== "buy" && side !== "sell") return problem("bad-side", `Side must be Buy or Sell, got "${at("Side")}"`);
    // Volume is plain lots in the export (e.g. "23.28").
    const volume = decimal(at("Volume"));
    if (!validVolume(volume, sizeStep)) return problem("bad-volume", `Volume "${at("Volume")}" is invalid for ${symbol}`);

    const open = parseWallTime(at("Open time"), serverZone);
    const close = parseWallTime(at("Close time"), serverZone);
    for (const [name, t] of [["Open time", open], ["Close time", close]] as const) {
      if (!t.ok) {
        return t.reason === "skipped"
          ? problem("skipped-time", `${name} "${at(name)}" falls in an hour the server's clock skipped, so it can't be placed`)
          : problem("bad-time", `${name} "${at(name)}" is not a date and time`);
      }
      if (t.ambiguous) return problem("ambiguous-time", `${name} "${at(name)}" falls in an hour the server's clock repeated, so it can't be placed`);
    }
    if (!open.ok || !close.ok) return;
    if (close.at < open.at) return problem("bad-time", "Close time precedes open time");

    const num = (name: CtraderColumn, { optional = false, positive = false } = {}): number | null | undefined => {
      const v = at(name);
      if (v === "") return optional ? null : undefined;
      const n = decimal(v);
      if (optional && positive && n === 0) return null;
      if (!Number.isFinite(n) || (positive && n <= 0)) return undefined;
      return n;
    };
    const values = {
      openPrice: num("Open price", { positive: true }),
      closePrice: num("Close price", { positive: true }),
      profit: num("Profit"),
      commission: num("Commission"),
      swap: num("Swap", { optional: true }),
      net: num("Net profit"),
      stop: num("Stop loss", { optional: true, positive: true }),
      target: num("Take profit", { optional: true, positive: true }),
    };
    const bad = Object.entries(values).find(([, v]) => v === undefined);
    if (bad) return problem("bad-number", `${bad[0]} is not a usable number`);
    // cTrader writes a charge as negative; a positive commission (a rebate) would be read as a cost.
    if ((values.commission ?? 0) > 0) return problem("bad-number", "Commission is positive; cTrader writes a charge as a negative number");

    const key = `${positionId}|${close.at.toISOString()}|${volume}`;
    const row: ExportRow = {
      line,
      positionId,
      symbol,
      side: side === "buy" ? "Buy" : "Sell",
      volume,
      openAt: open.at,
      closeAt: close.at,
      openWall: toWallTime(open.at, options.userZone),
      closeWall: toWallTime(close.at, options.userZone),
      openPrice: values.openPrice!,
      closePrice: values.closePrice!,
      profit: values.profit!,
      commission: values.commission!,
      swap: values.swap ?? 0,
      net: values.net!,
      stop: values.stop ?? null,
      target: values.target ?? null,
      // Keyed on the close as a UTC instant, so a change of file time zone keeps the same key.
      key,
    };
    const prior = seen.get(key);
    if (prior) {
      const fields = ["symbol", "side", "openPrice", "closePrice", "profit", "commission", "swap", "net", "stop", "target"] as const;
      if (prior.openAt.getTime() !== row.openAt.getTime() || fields.some((f) => prior[f] !== row[f])) {
        return problem("closes-disagree", `Conflicting details for the close on line ${prior.line}`);
      }
      return problem("duplicate-row", `The same close as line ${prior.line} (Position ID, close time and volume); the copy is left out`);
    }
    seen.set(key, row);
    rows.push(row);
  });
  return { rows, problems };
}

export type StopStatus =
  | { readonly kind: "given"; readonly stop: number }
  | { readonly kind: "needs-initial"; readonly fileStops: readonly number[] }
  | { readonly kind: "none" };

export interface ImportTrade {
  readonly positionId: string;
  readonly symbol: string;
  readonly direction: "long" | "short";
  readonly openAt: Date;
  readonly openWall: string;
  readonly entry: number;
  readonly closes: readonly ExportRow[];
  /** Lots closed in the file. */
  readonly lots: number;
  readonly gross: number;
  /** Positive = a cost, like core `Costs`. */
  readonly commission: number;
  /** Positive = a charge (the file signs a charge negative). */
  readonly swap: number;
  readonly net: number;
  readonly target: number | null;
  readonly stop: StopStatus;
  readonly keys: readonly string[];
  /**
   * Lots still open, when the caller knows the opened lots (cTrader's open-positions list, not a
   * history export). A trade with lots still open is held until it is fully closed.
   */
  readonly openLots: number;
}

export interface GroupOptions {
  /** Opened lots per Position ID, from the open-positions list; absent = every position is fully closed. */
  readonly openedLots?: ReadonlyMap<string, number>;
}

/** Group rows by Position ID into trades, oldest first. Costs come from the file (design-direction §2.5). */
export function groupTrades(rows: readonly ExportRow[], options: GroupOptions = {}): { readonly trades: readonly ImportTrade[]; readonly problems: readonly RowProblem[] } {
  const problems: RowProblem[] = [];
  const ids = [...new Set(rows.map((r) => r.positionId))];
  const trades: ImportTrade[] = [];
  for (const id of ids) {
    const closes = rows.filter((r) => r.positionId === id).sort((a, b) => a.closeAt.getTime() - b.closeAt.getTime());
    const first = closes[0]!;
    if (closes.some((r) => r.symbol !== first.symbol || r.side !== first.side || r.openPrice !== first.openPrice || r.openAt.getTime() !== first.openAt.getTime())) {
      for (const r of closes) problems.push({ line: r.line, positionId: id, kind: "closes-disagree", message: `Position ${id}: its closes disagree on pair, side, open time or open price` });
      continue;
    }
    const direction = first.side === "Buy" ? "long" : "short";
    const entry = first.openPrice;
    const stops = closes.map((r) => r.stop).filter((s): s is number => s !== null);
    // The initial stop is not in the file when the stop was moved: at or past entry, or different
    // between the trade's closes (Ikram, 19 Nov 2026).
    // A stop added or removed between closes is a moved stop too.
    const moved = stops.some((s) => (direction === "long" ? s >= entry : s <= entry)) || new Set(stops).size > 1 || (stops.length > 0 && stops.length < closes.length);
    const stop: StopStatus = !stops.length ? { kind: "none" } : moved ? { kind: "needs-initial", fileStops: stops } : { kind: "given", stop: stops[0]! };
    const lots = closes.reduce((a, r) => a + r.volume, 0);
    const opened = options.openedLots?.get(id);
    if (opened !== undefined && lots - opened > 1e-9) {
      for (const r of closes) problems.push({ line: r.line, positionId: id, kind: "closed-more-than-opened", message: `Position ${id}: ${lots} lots closed but ${opened} opened` });
      continue;
    }
    trades.push({
      positionId: id,
      symbol: first.symbol,
      direction,
      openAt: first.openAt,
      openWall: first.openWall,
      entry,
      closes,
      lots,
      gross: closes.reduce((a, r) => a + r.profit, 0),
      commission: 0 - closes.reduce((a, r) => a + r.commission, 0),
      swap: 0 - closes.reduce((a, r) => a + r.swap, 0),
      net: closes.reduce((a, r) => a + r.profit + r.commission + r.swap, 0),
      // Like "Stop loss", "Take profit" is the value at each close: one that differs was moved, so
      // it isn't the planned target (rules-auditor, 27 Nov).
      target: closes.every((c) => c.target === first.target) ? first.target : null,
      stop,
      keys: closes.map((r) => r.key),
      openLots: opened !== undefined && opened - lots > 1e-9 ? opened - lots : 0,
    });
  }
  trades.sort((a, b) => a.openAt.getTime() - b.openAt.getTime());
  return { trades, problems };
}

export interface ImportPreview {
  readonly trades: readonly ImportTrade[];
  /** Positions with no close in the journal yet, fully closed. */
  readonly fresh: readonly ImportTrade[];
  /** Every close already in the journal: skipped. */
  readonly duplicates: readonly ImportTrade[];
  /** Positions with some closes already in and new ones in this file: the new closes join the existing trade. */
  readonly additions: readonly { readonly trade: ImportTrade; readonly newCloses: number }[];
  /** Positions with lots still open: held until fully closed (19 Nov 2026). */
  readonly held: readonly ImportTrade[];
  readonly needsStop: readonly ImportTrade[];
  /** Rows whose Net profit disagrees with Profit + Commission + Swap by more than a cent. */
  readonly netMismatches: readonly ExportRow[];
  /** Rows left out, each with its reason. */
  readonly problems: readonly RowProblem[];
  /**
   * Positions left out because one of their rows has a problem: importing the rest would record a
   * partly closed trade as fully closed (wrong lots, net and R). Fix the file and import again.
   */
  readonly blocked: readonly string[];
}

/** What an import would do, given the de-dupe keys already in the journal. */
export function previewImport(text: string, imported: ReadonlySet<string>, options: CtraderOptions & GroupOptions): ImportPreview {
  const parsed = parseExport(text, options);
  const blockedIds = new Set(parsed.problems.filter(blocksPosition).map((p) => p.positionId));
  const grouped = groupTrades(
    parsed.rows.filter((r) => !blockedIds.has(r.positionId)),
    options,
  );
  for (const p of grouped.problems) blockedIds.add(p.positionId);
  const trades = grouped.trades;
  const held = trades.filter((t) => t.openLots > 0);
  const closed = trades.filter((t) => t.openLots === 0);
  // De-dupe close by close (Position ID + close instant + lots).
  const duplicates = closed.filter((t) => t.keys.every((k) => imported.has(k)));
  const fresh = closed.filter((t) => t.keys.every((k) => !imported.has(k)));
  const additions = closed
    .filter((t) => !duplicates.includes(t) && !fresh.includes(t))
    .map((trade) => ({ trade, newCloses: trade.keys.filter((k) => !imported.has(k)).length }));
  return {
    trades,
    fresh,
    duplicates,
    additions,
    held,
    needsStop: [...fresh, ...additions.map((a) => a.trade)].filter((t) => t.stop.kind === "needs-initial"),
    netMismatches: parsed.rows.filter((r) => Math.abs(r.profit + r.commission + r.swap - r.net) > 0.011),
    problems: [...parsed.problems, ...grouped.problems],
    blocked: [...blockedIds].filter((id) => id !== ""),
  };
}
