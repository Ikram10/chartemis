import {
  CTRADER_COLUMNS,
  CTRADER_SERVER_ZONE,
  groupTrades as coreGroupTrades,
  parseExport as coreParseExport,
  previewImport as corePreviewImport,
  TZ_UK,
  wallTime,
  zonedWallTimeToUtc,
  type ExportRow as CoreExportRow,
  type ImportPreview as CorePreview,
  type ImportTrade as CoreImportTrade,
  type RowProblem,
  type StopStatus,
} from "@chartemis/core";
import { LAB_INSTRUMENTS, LAB_SETTINGS, labInstrument, labPipValue } from "./trading-settings";
import { FIXTURE_TRADES, type FixturePair, type FixtureTrade } from "./fixtures";
import { PIP } from "./trade-entry";

/**
 * cTrader CSV import, lab side (design-direction §2.5). The parsing, grouping, de-dupe and stop
 * status are core `import/ctrader.ts` (Phase 4A); this file builds the sample export from the
 * fixture month and maps core's rows onto the lab's pair names and UK times.
 * - One row per closing deal; partial closes share a Position ID, so a trade = one Position ID.
 * - De-dupe key = Position ID + Close time + Volume.
 * - Times are cTrader server time (Eastern European Time, UTC+2/+3), converted to Europe/London.
 * - "Stop loss" is the stop when that part closed, not the initial stop: a trade whose file stop
 *   sits at or past entry is flagged "Initial stop needed" (Ikram, 19 Nov 2026).
 */

export { COLUMN_MAPPING, CTRADER_COLUMNS, splitCsvLine } from "@chartemis/core";

/** cTrader server time zone (EET with EU daylight saving). */
export const SERVER_ZONE = CTRADER_SERVER_ZONE;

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
    const pipValue = labPipValue(t.pair, t.pair === "USD/CAD" ? t.entry : undefined);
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

/** A core row in the lab's shape: the fixture pair and UK wall times. */
export interface ExportRow extends CoreExportRow {
  readonly pair: FixturePair;
  /** UK wall time "YYYY-MM-DDTHH:MM:SS". */
  readonly openUk: string;
  readonly closeUk: string;
}

const pairOf = (symbol: string) => labInstrument(symbol).label as FixturePair;
const labOptions = (zone: string) => ({ serverZone: zone, userZone: LAB_SETTINGS.timeZone, instruments: LAB_INSTRUMENTS });
const labRow = (r: CoreExportRow): ExportRow => ({ ...r, pair: pairOf(r.symbol), openUk: r.openWall, closeUk: r.closeWall });

/** The lab's sample files are fixtures, so a row problem is a bug: it throws with core's message. */
function throwOnProblems(problems: readonly RowProblem[]) {
  if (problems.length) throw new Error(problems[0]!.message);
}

/** Parse a cTrader export through core. Times are read in `zone` (server time by default) and returned in UK time. */
export function parseExport(text: string, zone: string = SERVER_ZONE): ExportRow[] {
  const parsed = coreParseExport(text, labOptions(zone));
  throwOnProblems(parsed.problems);
  return parsed.rows.map(labRow);
}

export type { StopStatus };

export interface ImportTrade extends Omit<CoreImportTrade, "direction" | "closes"> {
  readonly pair: FixturePair;
  readonly direction: "Long" | "Short";
  readonly openUk: string;
  readonly closes: readonly ExportRow[];
}

const labTrade = (t: CoreImportTrade): ImportTrade => ({
  ...t,
  pair: pairOf(t.symbol),
  direction: t.direction === "long" ? "Long" : "Short",
  openUk: t.openWall,
  closes: t.closes.map(labRow),
});

/** Group rows by Position ID into trades, oldest first (core `groupTrades`). */
export function groupTrades(rows: readonly ExportRow[]): ImportTrade[] {
  const grouped = coreGroupTrades(rows);
  throwOnProblems(grouped.problems);
  return grouped.trades.map(labTrade);
}

export interface ImportPreview extends Omit<CorePreview, "trades" | "fresh" | "duplicates" | "additions" | "held" | "needsStop" | "netMismatches"> {
  readonly trades: readonly ImportTrade[];
  readonly fresh: readonly ImportTrade[];
  readonly duplicates: readonly ImportTrade[];
  readonly additions: readonly { readonly trade: ImportTrade; readonly newCloses: number }[];
  readonly held: readonly ImportTrade[];
  readonly needsStop: readonly ImportTrade[];
  readonly netMismatches: readonly ExportRow[];
}

/** What an import would do, given the de-dupe keys already in the journal (core `previewImport`). */
export function previewImport(text: string, imported: ReadonlySet<string>, zone: string = SERVER_ZONE): ImportPreview {
  const p = corePreviewImport(text, imported, labOptions(zone));
  throwOnProblems(p.problems);
  return {
    ...p,
    trades: p.trades.map(labTrade),
    fresh: p.fresh.map(labTrade),
    duplicates: p.duplicates.map(labTrade),
    additions: p.additions.map((x) => ({ trade: labTrade(x.trade), newCloses: x.newCloses })),
    held: p.held.map(labTrade),
    needsStop: p.needsStop.map(labTrade),
    netMismatches: p.netMismatches.map(labRow),
  };
}

/** The lab's journal before this import: every fixture trade up to 18 Nov is already in (fixtures.md: Import for 19 Nov is still to do). */
export function importedThrough18Nov(): Set<string> {
  const rows = parseExport(sampleExport());
  const day19 = rows.filter((r) => r.openUk.startsWith("2026-11-19")).map((r) => r.positionId);
  return new Set(rows.filter((r) => !day19.includes(r.positionId)).map((r) => r.key));
}
