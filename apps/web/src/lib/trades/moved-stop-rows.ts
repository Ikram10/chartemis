/**
 * Stops that look moved (premium plan D4, Ikram 17 Dec 2026), as a review list: pure, so the live
 * loader and its tests share it. Only unconfirmed imported stops are asked about, once each: Keep
 * confirms the file's stop (it then reads "Confirmed by you" and is never asked again), Correct sets
 * the stop the trade opened with. Nothing here changes a figure.
 */
import { pairLabel } from "@/lib/format";
import { computeR, likelyMovedStop, MOVED_STOP_SHARE, smallestAllowedRiskPct, type MovedStopCheck, type RiskSettings } from "@chartemis/core";
import type { GradeTrade } from "@/lib/grading/engine";
import type { TradeListRow } from "./mapping";

export interface StopProvenance {
  readonly source: string;
  readonly stopSource: string | null;
  /** The risk cap a saved grade recorded for the trade, %; null when ungraded or unrecorded. */
  readonly gradedCapPct: number | null;
}

export interface MovedStopRow {
  readonly id: string;
  readonly rev: number;
  readonly label: string;
  readonly direction: "long" | "short";
  readonly entry: number;
  readonly stop: number;
  readonly riskPct: number | null;
  readonly r: number | null;
  readonly check: Extract<MovedStopCheck, { flag: true }>;
  /** What the check measured against: a saved grade's cap, or your risk settings today. */
  readonly basis: "graded" | "current" | "step";
  readonly graded: boolean;
  /** Everything computeR needs for the before-and-after preview. */
  readonly preview: {
    readonly lots: number;
    readonly pipSize: number;
    readonly pipValuePerLot: number | null;
    readonly gross: number;
    readonly commission: number;
    readonly swap: number;
    readonly priceDigits: number;
  };
}

const digits = (pipSize: number) => Math.max(0, Math.round(-Math.log10(pipSize)) + 1);

const rowLabel = (t: GradeTrade) => `${t.dateLabel} · ${t.openTime} · ${pairLabel(t.pair)} ${t.direction.toLowerCase()}`;
const previewOf = (t: GradeTrade): MovedStopRow["preview"] => ({
  lots: t.lots,
  pipSize: t.pipSize,
  pipValuePerLot: t.pipValuePerLot,
  gross: t.gross,
  commission: t.commission,
  swap: t.swap,
  priceDigits: t.priceDigits ?? digits(t.pipSize),
});

export function movedStopRows(
  trades: readonly GradeTrade[],
  provenance: ReadonlyMap<string, StopProvenance>,
  risk: Pick<RiskSettings, "maxRiskPct" | "discretionRiskPct" | "drawdown"> | null,
): MovedStopRow[] {
  const rows: MovedStopRow[] = [];
  for (const t of trades) {
    const p = provenance.get(t.slug);
    // Only an import's unconfirmed stop: a stop you typed or confirmed is your word (asked once).
    if (!p || p.source === "manual" || p.stopSource !== "inferred" || t.stopField === null) continue;
    const direction = t.direction === "Short" ? "short" : "long";
    const riskMoney = t.rResult.kind === "ok" ? t.rResult.risk : null;
    const riskPct = riskMoney !== null && t.balanceBefore !== null && t.balanceBefore > 0 ? (riskMoney / t.balanceBefore) * 100 : null;
    const smallest = smallestAllowedRiskPct(risk, p.gradedCapPct);
    const check = likelyMovedStop({ direction, entry: t.entry, stop: t.stopField, riskPct, smallestAllowedPct: smallest, stepSize: t.pipSize });
    if (!check.flag) continue;
    rows.push({
      id: t.slug,
      rev: t.rev,
      label: rowLabel(t),
      direction,
      entry: t.entry,
      stop: t.stopField,
      riskPct,
      r: t.rResult.kind === "ok" ? t.rResult.r : null,
      check,
      basis: check.reason === "under-one-step" ? "step" : p.gradedCapPct !== null && p.gradedCapPct <= (smallestAllowedRiskPct(risk) ?? Infinity) ? "graded" : "current",
      graded: t.previous !== null,
      preview: previewOf(t),
    });
  }
  return rows;
}

const pct = (x: number) => `${x < 0.01 ? x.toFixed(3) : x.toFixed(2)}%`;

/** Why a stop is asked about, as plain figures (Check stops and the import preview). */
export function movedStopReason({ check: c, basis }: Pick<MovedStopRow, "check" | "basis">): string {
  if (c.reason === "under-one-step") return `The stop is ${c.steps.toFixed(1)} price steps from entry, under one, so it was probably moved.`;
  return `It risked ${pct(c.riskPct)} of balance. ${basis === "graded" ? "The risk cap saved with its grade" : "Your smallest allowed risk"} is ${pct(c.thresholdPct / MOVED_STOP_SHARE)}, so a stop this tight was probably moved.`;
}

/** An imported position before it is saved, with its costs as positive charges. */
export interface ImportedStop {
  readonly direction: "long" | "short";
  readonly entry: number;
  readonly stop: number;
  readonly lots: number;
  readonly pipSize: number;
  readonly pipValuePerLot: number | null;
  readonly gross: number;
  readonly commission: number;
  readonly swap: number;
  readonly balanceBefore: number | null;
}

/** What the import preview shows for a file stop that looks moved: why, and what a typed one would change. */
export type ImportedStopCheck = Pick<MovedStopRow, "direction" | "entry" | "preview" | "check" | "basis" | "r">;

/** The same check before a trade is imported, on your risk settings today; null when nothing looks wrong. */
export function importedStopCheck(t: ImportedStop, risk: Pick<RiskSettings, "maxRiskPct" | "discretionRiskPct" | "drawdown"> | null): ImportedStopCheck | null {
  const res = t.pipValuePerLot === null ? null : computeR({ direction: t.direction, entry: t.entry, stop: t.stop, lots: t.lots, pipSize: t.pipSize, pipValuePerLot: t.pipValuePerLot, grossPnl: t.gross, commission: t.commission, swap: t.swap });
  const ok = res?.kind === "ok" ? res : null;
  const riskPct = ok && t.balanceBefore !== null && t.balanceBefore > 0 ? (ok.risk / t.balanceBefore) * 100 : null;
  const check = likelyMovedStop({ direction: t.direction, entry: t.entry, stop: t.stop, riskPct, smallestAllowedPct: smallestAllowedRiskPct(risk), stepSize: t.pipSize });
  if (!check.flag) return null;
  return {
    direction: t.direction,
    entry: t.entry,
    check,
    basis: check.reason === "under-one-step" ? "step" : "current",
    r: ok ? ok.r : null,
    preview: { lots: t.lots, pipSize: t.pipSize, pipValuePerLot: t.pipValuePerLot, gross: t.gross, commission: t.commission, swap: t.swap, priceDigits: digits(t.pipSize) },
  };
}

export interface NoRWinners {
  readonly total: number;
  /** No stop, or one on the wrong side: typing the initial stop gives the trade its R. */
  readonly needStop: number;
  /** The instrument has no pip value in the account's currency (Q115). */
  readonly noRate: number;
}

/**
 * Winning trades (net above zero) with no R, and why: they are left out of every R figure, so results in
 * R read lower than the trading was. Null when there are none.
 */
export function noRWinners(rows: readonly Pick<TradeListRow, "tradeType" | "net" | "r" | "rStatus">[]): NoRWinners | null {
  const won = rows.filter((t) => t.tradeType === "live" && t.r === null && t.net !== null && t.net > 0);
  const noRate = won.filter((t) => t.rStatus === "no-pip-value").length;
  return won.length ? { total: won.length, needStop: won.length - noRate, noRate } : null;
}

export interface MissingStopRow extends Pick<MovedStopRow, "id" | "rev" | "label" | "direction" | "entry" | "graded" | "preview"> {
  /** The unusable stop the trade has (at entry, or on the profit side); null with none. */
  readonly fileStop: number | null;
  readonly winner: boolean;
  /** You typed this trade: its stop is changed with Edit, not here (0037). */
  readonly typed: boolean;
}

/** Trades with no usable stop, winners first, each group in the order given (newest first). */
export function missingStopRows(trades: readonly GradeTrade[], provenance: ReadonlyMap<string, Pick<StopProvenance, "source">>): MissingStopRow[] {
  return trades
    .filter((t) => (t.rResult.kind === "no-stop" || t.rResult.kind === "invalid-stop") && provenance.has(t.slug))
    .map((t) => ({
      id: t.slug,
      rev: t.rev,
      label: rowLabel(t),
      direction: t.direction === "Short" ? ("short" as const) : ("long" as const),
      entry: t.entry,
      fileStop: t.stopField,
      winner: t.net > 0,
      typed: provenance.get(t.slug)!.source === "manual",
      graded: t.previous !== null,
      preview: previewOf(t),
    }))
    .sort((a, b) => Number(b.winner) - Number(a.winner));
}

export type BulkStopInput = Pick<TradeListRow, "id" | "rev" | "accountId" | "source" | "tradeType" | "stopSource" | "rStatus" | "stop">;

export interface BulkStops<T> {
  readonly ready: readonly T[];
  /** Left out: they look moved, so each is asked about on Check stops. */
  readonly moved: number;
  /** Left out: older than the trades the check read. */
  readonly unchecked: number;
  /** Left out: an unusable stop, no R, or an archived account. */
  readonly blocked: number;
}

/** Which of the trades shown "Confirm all shown" may confirm (D4: never a stop that looks moved or wasn't checked). */
export function bulkStops<T extends BulkStopInput>(rows: readonly T[], known: { readonly checked: ReadonlySet<string>; readonly moved: ReadonlySet<string>; readonly activeAccounts: ReadonlySet<string> }): BulkStops<T> {
  const ready: T[] = [];
  let moved = 0;
  let unchecked = 0;
  let blocked = 0;
  for (const t of rows) {
    if (t.tradeType !== "live" || t.source === "manual" || t.stopSource !== "inferred" || t.stop === null) continue;
    if (t.rStatus !== "ok" || t.rev === undefined || !known.activeAccounts.has(t.accountId)) blocked++;
    else if (known.moved.has(t.id)) moved++;
    else if (!known.checked.has(t.id)) unchecked++;
    else ready.push(t);
  }
  return { ready, moved, unchecked, blocked };
}

export type CorrectionPreview =
  | { readonly ok: true; readonly r: number; readonly risk: number }
  | { readonly ok: false; readonly reason: "unreadable" | "wrong-side" | "no-pip-value" };

/**
 * What a corrected stop would make the trade's R, worked out exactly as the save will (core computeR,
 * net of every cost), so the trader sees the change before saving it.
 */
export function correctionPreview(row: Pick<MovedStopRow, "direction" | "entry" | "preview">, stop: number | null): CorrectionPreview {
  if (stop === null || !Number.isFinite(stop) || stop <= 0) return { ok: false, reason: "unreadable" };
  if (row.preview.pipValuePerLot === null) return { ok: false, reason: "no-pip-value" };
  const p = row.preview;
  const res = computeR({ direction: row.direction, entry: row.entry, stop, lots: p.lots, pipSize: p.pipSize, pipValuePerLot: p.pipValuePerLot!, grossPnl: p.gross, commission: p.commission, swap: p.swap });
  return res.kind === "ok" ? { ok: true, r: res.r, risk: res.risk } : { ok: false, reason: "wrong-side" };
}

/**
 * The trade page's preview input (Codex review of #219, P1): the pip value is the instrument's at the
 * entry rate, the same figure the correction saves R on, never the one implied by the result.
 */
export function stopPreviewOf(t: {
  readonly direction: "long" | "short";
  readonly entry: number;
  readonly r: number | null;
  readonly lots: number | null;
  readonly pipSize: number | null;
  readonly entryPipValuePerLot: number | null;
  readonly gross: number | null;
  readonly commission: number;
  readonly swap: number;
  readonly priceDigits: number;
}): (Pick<MovedStopRow, "direction" | "entry" | "preview"> & { readonly r: number | null }) | undefined {
  if (t.pipSize === null || t.lots === null || t.gross === null) return undefined;
  return {
    direction: t.direction,
    entry: t.entry,
    r: t.r,
    preview: { lots: t.lots, pipSize: t.pipSize, pipValuePerLot: t.entryPipValuePerLot, gross: t.gross, commission: t.commission, swap: t.swap, priceDigits: t.priceDigits },
  };
}
