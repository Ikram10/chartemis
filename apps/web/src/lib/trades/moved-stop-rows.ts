/**
 * Stops that look moved (premium plan D4, Ikram 17 Dec 2026), as a review list: pure, so the live
 * loader and its tests share it. Only unconfirmed imported stops are asked about, once each: Keep
 * confirms the file's stop (it then reads "Confirmed by you" and is never asked again), Correct sets
 * the stop the trade opened with. Nothing here changes a figure.
 */
import { computeR, likelyMovedStop, smallestAllowedRiskPct, type MovedStopCheck, type RiskSettings } from "@chartemis/core";
import type { GradeTrade } from "@/lib/grading/engine";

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
      label: `${t.dateLabel} · ${t.openTime} · ${t.pair} ${t.direction.toLowerCase()}`,
      direction,
      entry: t.entry,
      stop: t.stopField,
      riskPct,
      r: t.rResult.kind === "ok" ? t.rResult.r : null,
      check,
      basis: check.reason === "under-one-step" ? "step" : p.gradedCapPct !== null && p.gradedCapPct <= (smallestAllowedRiskPct(risk) ?? Infinity) ? "graded" : "current",
      graded: t.previous !== null,
      preview: {
        lots: t.lots,
        pipSize: t.pipSize,
        pipValuePerLot: t.pipValuePerLot,
        gross: t.gross,
        commission: t.commission,
        swap: t.swap,
        priceDigits: t.priceDigits ?? digits(t.pipSize),
      },
    });
  }
  return rows;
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
