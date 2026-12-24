import type { GradeSnapshot } from "@chartemis/core";
import { scoreIn, sectionsOf } from "@/lib/grading/snapshot-groups";
import { isVerdict } from "@/lib/grading/stored";
import { gradeView, ratingOf, type RatingView } from "@/lib/grading/view";
import type { HistoryGrade, HistoryTrade } from "./history";
import type { TradeListRow } from "./mapping";

/**
 * The Trades list from the compact history (readiness plan 3.4). Pure. A stored grade is drawn as `gradeView` draws the whole snapshot, never re-decided (non-negotiables 2 and 3).
 */
const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A stored grade's rating; null when there is no snapshot, or it can't be read (the trade still reads as graded). */
export function ratingOfHistory(g: HistoryGrade, reasons: Readonly<Record<string, string>> | undefined, dataFlag: boolean): RatingView | null {
  const groups = g.schema === 1 ? sectionsOf(g.groups) : null;
  const score = scoreIn(g.score);
  if (!groups || !score || !isVerdict(g.verdict)) return null;
  // Every field `gradeView` puts in a rating; the history leaves out the model's name, which no list shows.
  const snapshot = {
    schema: 1,
    model: { id: g.model_id ?? "", name: "", passMark: finite(g.pass_mark) },
    groups: groups.map((x) => ({ ...x, rules: x.rules.map((r) => (reasons?.[r.id] ? { ...r, reason: reasons[r.id]! } : r)) })),
    score: { basis: groups.some((x) => x.graded) ? "sections" : "rules", ...score },
    verdict: g.verdict,
    discretionary: g.discretionary,
    riskPct: finite(g.risk_pct),
    riskCapPct: finite(g.risk_cap),
  } as unknown as GradeSnapshot;
  return ratingOf(gradeView(snapshot, { verdict: g.verdict, aPlus: g.a_plus }), dataFlag, g.execution_stars);
}

export interface ListLookups {
  readonly modelName: (id: string) => string | null;
  readonly tagOf: ReadonlyMap<string, { readonly value: string; readonly category: string }>;
  /** Typed reasons by trade, then rule. */
  readonly reasons: ReadonlyMap<string, Readonly<Record<string, string>>>;
  /** Trades whose MAE / MFE breaks Q6; null when that couldn't be checked, so every laurel waits (Q80). */
  readonly broken: ReadonlySet<string> | null;
}

const one = <T extends string>(v: string | null, allowed: readonly T[]): T | null => allowed.find((x) => x === v) ?? null;

export function listRowOf(t: HistoryTrade, { modelName, tagOf, reasons, broken }: ListLookups): TradeListRow {
  const tags = t.grade ? t.tagIds.flatMap((id) => tagOf.get(id) ?? []) : [];
  const dataFlag = t.r_status !== "ok" || t.r === null || broken === null || broken.has(t.id);
  return {
    id: t.id,
    accountId: t.account_id,
    symbol: t.symbol,
    direction: t.direction === "short" ? "short" : "long",
    tradeType: "live",
    openedAt: t.opened_at,
    modelName: t.model_id ? modelName(t.model_id) : null,
    discretionary: t.discretionary,
    window: t.window,
    net: t.net,
    r: t.r,
    rStatus: one(t.r_status, ["ok", "no-stop", "invalid-stop", "no-pip-value", "missed"]) ?? "no-stop",
    result: one(t.result, ["win", "breakeven", "loss"]),
    stop: t.stop,
    entry: t.entry,
    closedAt: t.closed_at,
    gross: t.gross,
    commission: t.commission,
    swap: t.swap,
    lots: t.lots,
    pips: t.pips,
    instrumentId: t.instrument_id,
    stopSource: t.stop_source,
    graded: t.grade !== null,
    rating: t.grade ? ratingOfHistory(t.grade, reasons.get(t.id), dataFlag) : null,
    setupTag: tags.find((x) => x.category.toLowerCase() === "setups")?.value ?? null,
    tagValues: tags.length ? tags.map((x) => x.value) : undefined,
  };
}
