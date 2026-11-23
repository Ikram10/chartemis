import { pipValuePerLotUsd, TZ_UK, wallTime, zonedWallTimeToUtc } from "@chartemis/core";
import { FIXTURE_TRADES, type FixturePair, type FixtureTrade } from "./fixtures";
import { PIP } from "./trade-entry";

/**
 * cTrader CSV import (design-direction §2.5; format from Ikram's real export, 19 Nov 2026; only
 * the headers are copied, the rows below are built from the fixture month).
 * - One row per closing deal; partial closes share a Position ID, so a trade = one Position ID.
 * - De-dupe key = Position ID + Close time + Volume.
 * - Times are cTrader server time (Eastern European Time, UTC+2/+3), converted to Europe/London.
 * - "Stop loss" is the stop when that part closed, not the initial stop: a trade whose file stop
 *   sits at or past entry is flagged "Initial stop needed" (Ikram, 19 Nov 2026).
 */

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

/** Where each file column goes, for the mapping step. */
export const COLUMN_MAPPING: readonly { readonly column: (typeof CTRADER_COLUMNS)[number]; readonly field: string }[] = [
  { column: "Position ID", field: "Trade (partials share it) · de-dupe key" },
  { column: "Symbol", field: "Pair (".concat(".raw suffix dropped)") },
  { column: "Side", field: "Direction" },
  { column: "Volume", field: "Lots closed · de-dupe key" },
  { column: "Open time", field: "Entry time (server time → UK)" },
  { column: "Open price", field: "Entry price" },
  { column: "Close time", field: "Exit time (server time → UK) · de-dupe key" },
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
export const SERVER_ZONE = "Europe/Athens";

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (w: { year: number; month: number; day: number; hour: number; minute: number; second?: number }) =>
  `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}:${pad(w.second ?? 0)}`;

/** A UK fixture time on a November day, written as cTrader server time. */
function serverTime(day: number, hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const w = wallTime(zonedWallTimeToUtc(2026, 11, day, h, m, TZ_UK), SERVER_ZONE);
  return fmt({ ...w, second: 0 });
}

const cents = (n: number) => Math.round(n * 100) / 100;
const symbolOf = (pair: FixturePair) => (pair === "EUR/USD" ? "EURUSD.raw" : "USDCAD.raw");

/**
 * The stop cTrader shows on a close, for the sample: unchanged on a stop-out, a target or a manual
 * close; at entry once moved to breakeven; at the exit price for a trailed stop. Assumption for the
 * sample only: on the SMC fixture trades the M5 BOS (breakeven) came before the 5R partial.
 */
function fileStop(t: FixtureTrade, kind: FixtureTrade["exits"][number]["kind"], price: number): number {
  if (kind === "Breakeven stop" || kind === "Partial at 5R") return t.entry;
  if (kind === "Trailed stop") return price;
  return t.stop;
}

/** The fixture month as a cTrader export (1 row per close), Position IDs 7000001…, newest first like cTrader. */
export function sampleExport(trades: readonly FixtureTrade[] = FIXTURE_TRADES): string {
  const rows: string[][] = [];
  trades.forEach((t, i) => {
    const dom = Number(t.day.split(" ")[0]);
    const sign = t.direction === "Long" ? 1 : -1;
    const pipValue = pipValuePerLotUsd(t.pair === "EUR/USD" ? "EURUSD" : "USDCAD", t.pair === "USD/CAD" ? t.entry : undefined);
    for (const e of t.exits) {
      const profit = cents(((sign * (e.price - t.entry)) / PIP) * e.lots * pipValue);
      const commission = -cents((t.commission * e.lots) / t.lots);
      rows.push([
        String(7_000_001 + i),
        symbolOf(t.pair),
        t.direction === "Long" ? "Buy" : "Sell",
        String(e.lots),
        serverTime(dom, t.time),
        String(t.entry),
        serverTime(dom, e.time),
        String(e.price),
        profit.toFixed(2),
        commission.toFixed(2),
        "0.0",
        cents(profit + commission).toFixed(2),
        String(fileStop(t, e.kind, e.price)),
        String(t.target),
        "",
        "",
        "",
        "ctrader",
      ]);
    }
  });
  rows.reverse();
  return [CTRADER_COLUMNS.join(","), ...rows.map((r) => r.join(","))].join("\n");
}

export interface ExportRow {
  readonly positionId: string;
  readonly pair: FixturePair;
  readonly side: "Buy" | "Sell";
  readonly volume: number;
  /** UK wall time "YYYY-MM-DDTHH:MM:SS". */
  readonly openUk: string;
  readonly closeUk: string;
  readonly openPrice: number;
  readonly closePrice: number;
  readonly profit: number;
  readonly commission: number;
  readonly swap: number;
  readonly net: number;
  readonly stop: number | null;
  readonly target: number | null;
  readonly key: string;
}

function serverInstant(server: string, zone: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(server);
  if (!m) throw new Error(`Not a cTrader time: "${server}"`);
  return new Date(zonedWallTimeToUtc(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), zone).getTime() + Number(m[6]) * 1000);
}
const toUk = (server: string, zone: string) => {
  const at = serverInstant(server, zone);
  return fmt({ ...wallTime(at, TZ_UK), second: at.getUTCSeconds() });
};

const pairOf = (symbol: string): FixturePair => {
  const s = symbol.replace(/\.raw$/i, "").toUpperCase();
  if (s === "EURUSD") return "EUR/USD";
  if (s === "USDCAD") return "USD/CAD";
  throw new Error(`Pair not traded: ${symbol}`);
};

/** Split one CSV line (RFC 4180: quoted fields may hold commas; "" is a quote). */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Parse a cTrader export. Times are read in `zone` (server time by default) and returned in UK time. */
export function parseExport(text: string, zone: string = SERVER_ZONE): ExportRow[] {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const cols = splitCsvLine(header!);
  const missing = CTRADER_COLUMNS.filter((c) => !cols.includes(c));
  if (missing.length) throw new Error(`Missing columns: ${missing.join(", ")}`);
  const at = (cells: string[], name: string) => cells[cols.indexOf(name)] ?? "";
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  return lines.filter((l) => l.trim()).map((line) => {
    const c = splitCsvLine(line);
    const side = at(c, "Side").trim().toLowerCase();
    if (side !== "buy" && side !== "sell") throw new Error(`Side must be Buy or Sell, got "${at(c, "Side")}"`);
    const volume = Number(at(c, "Volume"));
    // Volume is plain lots in the export (e.g. "23.28").
    if (!Number.isFinite(volume) || volume <= 0) throw new Error(`Volume must be lots above 0, got "${at(c, "Volume")}"`);
    const closeInstant = serverInstant(at(c, "Close time"), zone);
    const row = {
      positionId: at(c, "Position ID"),
      pair: pairOf(at(c, "Symbol")),
      side: (side === "buy" ? "Buy" : "Sell") as "Buy" | "Sell",
      volume,
      openUk: toUk(at(c, "Open time"), zone),
      closeUk: toUk(at(c, "Close time"), zone),
      openPrice: Number(at(c, "Open price")),
      closePrice: Number(at(c, "Close price")),
      profit: Number(at(c, "Profit")),
      commission: Number(at(c, "Commission")),
      swap: Number(at(c, "Swap")),
      net: Number(at(c, "Net profit")),
      stop: num(at(c, "Stop loss")),
      target: num(at(c, "Take profit")),
    };
    // Keyed on the close as a UTC instant, so a change of file time zone keeps the same key.
    return { ...row, key: `${row.positionId}|${closeInstant.toISOString()}|${row.volume}` };
  });
}

export type StopStatus = { readonly kind: "given"; readonly stop: number } | { readonly kind: "needs-initial"; readonly fileStops: readonly number[] } | { readonly kind: "none" };

export interface ImportTrade {
  readonly positionId: string;
  readonly pair: FixturePair;
  readonly direction: "Long" | "Short";
  readonly openUk: string;
  readonly entry: number;
  readonly closes: readonly ExportRow[];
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
}

/** Group rows by Position ID into trades, oldest first. Costs come from the file (design-direction §2.5). */
export function groupTrades(rows: readonly ExportRow[]): ImportTrade[] {
  const ids = [...new Set(rows.map((r) => r.positionId))];
  return ids
    .map((id) => {
      const closes = rows.filter((r) => r.positionId === id).sort((a, b) => (a.closeUk < b.closeUk ? -1 : 1));
      const first = closes[0]!;
      const direction = first.side === "Buy" ? "Long" : "Short";
      const entry = first.openPrice;
      if (closes.some((r) => r.pair !== first.pair || r.side !== first.side || r.openPrice !== first.openPrice)) {
        throw new Error(`Position ${id}: its closes disagree on pair, side or open price`);
      }
      const stops = closes.map((r) => r.stop).filter((s): s is number => s !== null);
      // The initial stop is not in the file when the stop was moved: at or past entry, or different
      // between the trade's closes (Ikram, 19 Nov 2026).
      const moved = stops.some((s) => (direction === "Long" ? s >= entry : s <= entry)) || new Set(stops).size > 1;
      const stop: StopStatus = !stops.length ? { kind: "none" } : moved ? { kind: "needs-initial", fileStops: stops } : { kind: "given", stop: stops[0]! };
      return {
        positionId: id,
        pair: first.pair,
        direction,
        openUk: first.openUk,
        entry,
        closes,
        lots: closes.reduce((a, r) => a + r.volume, 0),
        gross: closes.reduce((a, r) => a + r.profit, 0),
        commission: -closes.reduce((a, r) => a + r.commission, 0),
        swap: -closes.reduce((a, r) => a + r.swap, 0),
        net: closes.reduce((a, r) => a + r.profit + r.commission + r.swap, 0),
        target: first.target,
        stop,
        keys: closes.map((r) => r.key),
      } satisfies ImportTrade;
    })
    .sort((a, b) => (a.openUk < b.openUk ? -1 : 1));
}

export interface ImportPreview {
  readonly trades: readonly ImportTrade[];
  /** Positions with no close in the journal yet. */
  readonly fresh: readonly ImportTrade[];
  /** Every close already in the journal: skipped. */
  readonly duplicates: readonly ImportTrade[];
  /**
   * Positions with some closes already in and new ones in this file: the new closes are added to
   * the existing trade, never imported as a second trade. (A history export lists closed deals
   * only, so a part still open is not in it; Phase 4 reads cTrader's open positions to hold those.)
   */
  readonly additions: readonly { readonly trade: ImportTrade; readonly newCloses: number }[];
  readonly needsStop: readonly ImportTrade[];
  /** Rows whose Net profit disagrees with Profit + Commission + Swap by more than a cent. */
  readonly netMismatches: readonly ExportRow[];
}

/** What an import would do, given the de-dupe keys already in the journal. */
export function previewImport(text: string, imported: ReadonlySet<string>, zone: string = SERVER_ZONE): ImportPreview {
  const rows = parseExport(text, zone);
  const trades = groupTrades(rows);
  // De-dupe close by close (Position ID + close instant + lots).
  const duplicates = trades.filter((t) => t.keys.every((k) => imported.has(k)));
  const fresh = trades.filter((t) => t.keys.every((k) => !imported.has(k)));
  const additions = trades
    .filter((t) => !duplicates.includes(t) && !fresh.includes(t))
    .map((trade) => ({ trade, newCloses: trade.keys.filter((k) => !imported.has(k)).length }));
  return {
    trades,
    fresh,
    duplicates,
    additions,
    needsStop: [...fresh, ...additions.map((a) => a.trade)].filter((t) => t.stop.kind === "needs-initial"),
    netMismatches: rows.filter((r) => Math.abs(r.profit + r.commission + r.swap - r.net) > 0.011),
  };
}

/** The lab's journal before this import: every fixture trade up to 18 Nov is already in (fixtures.md: Import for 19 Nov is still to do). */
export function importedThrough18Nov(): Set<string> {
  const rows = parseExport(sampleExport());
  const day19 = rows.filter((r) => r.openUk.startsWith("2026-11-19")).map((r) => r.positionId);
  return new Set(rows.filter((r) => !day19.includes(r.positionId)).map((r) => r.key));
}
