/**
 * A backtest Stats tab (Phase 6C, docs/phases/phase-6.md "Stats tab"): a session's trades, or a model's
 * cohort, through the Phase 5 builders, in R only (a backtest balance is notional). Pure, so the lab
 * twin (the 6A fixtures) and the app (the backtest dataset) build the same view.
 *
 * - The figures, the buckets and the rule report count **rule-following graded** trades only:
 *   discretionary trades (Q186) and trades not graded yet are counted apart, as on the running strip.
 * - Discipline is pooled over the graded sections (Q139); a rule's follow rate and cost come from each
 *   trade's stored snapshot (non-negotiable 3), and a rule no longer in the model keeps its figures
 *   under its last text (Q-D).
 * - Under 10 trades the page greys every figure (design-direction §4).
 */
import { bucketBy, sequenceCurve, type AnalyticsTrade, type SequencePoint } from "@chartemis/core";
import type { GradedItem } from "@/lib/grading/figures";
import { dayTimeSections, repBucket, type BucketSection } from "@/lib/reports/buckets";
import { modelsReport, type ModelReportLine } from "@/lib/reports/models";
import { figuresOf, isRuleFollowing, type BtFigures, type FigureTrade } from "./figures";

export interface StatsModel {
  readonly id: string;
  readonly name: string;
  /** The ids of the rules in the model now; others are "no longer in the model" (Q-D). */
  readonly current: ReadonlySet<string>;
}

export interface BtStatsInput {
  /** Every trade in the set (session or cohort), graded or not. */
  readonly trades: readonly AnalyticsTrade[];
  /** Every trade logged in the session when `trades` is one rule set of it (Q194), for "All N logged"; absent = `trades`. */
  readonly allTrades?: readonly AnalyticsTrade[];
  /** Each graded trade's stored grade, by trade id. */
  readonly grades: ReadonlyMap<string, GradedItem>;
  readonly models: readonly StatsModel[];
  /** The breakeven band when trades don't carry their own (±0.1R by default; Q70). */
  readonly breakevenR: number;
  /** Your sessions and execution windows in your order, so empty ones read as gaps; trades' own labels follow. */
  readonly sessionLabels?: readonly string[];
  readonly windowLabels?: readonly string[];
  /** Each graded trade's rule set (`rule_hash` with its model), to say when a set pools several; absent = not known. */
  readonly ruleSetOf?: (tradeId: string) => string | null;
}

export interface BtStatsView {
  readonly counts: {
    readonly trades: number;
    /** Graded on a model, not discretionary: what every figure counts. */
    readonly ruleFollowing: number;
    readonly discretionary: number;
    readonly notGraded: number;
    /** Rule-following trades with no R (no usable stop): in the count, out of every R figure. */
    readonly withoutR: number;
  };
  readonly figures: BtFigures;
  /** Every trade in the set, graded or not (V1.2 P1): shown as a quieter line above the sections. */
  readonly all: BtFigures;
  /** Cumulative net R and its drawdown by trade number (#1…#N, replay order), rule-following trades with R. */
  readonly curve: readonly SequencePoint[];
  /**
   * How many rule sets (`rule_hash`, Q177/Q184) the rule-following trades were graded on: a session graded
   * across a model edit pools them, and the page says so (rules-auditor, 3 Dec).
   */
  readonly ruleSets: number;
  /** Sessions, execution windows, then Day & Time (day of the week, time of day, hold time). */
  readonly sections: readonly BucketSection[];
  /** The model's figures, Discipline and each rule's follow rate and cost. */
  readonly models: readonly ModelReportLine[];
}

const iso = (d: Date) => d.toISOString();

/** A derived label (session or window) as buckets: your order first, then any other label the trades carry. */
function labelSection<T extends AnalyticsTrade>(
  trades: readonly T[],
  id: string,
  title: string,
  column: string,
  description: string,
  labelOf: (t: T) => string | null,
  order: readonly string[],
  noneLabel: string,
  breakevenR: number,
): BucketSection {
  const extra = [...new Set(trades.flatMap((t) => (labelOf(t) === null || order.includes(labelOf(t)!) ? [] : [labelOf(t)!])))].sort();
  const defs = [...order, ...extra].map((label) => ({ key: label, label }));
  return { id, title, column, description, buckets: bucketBy(trades, defs, labelOf, { breakevenR, noneLabel }).map(repBucket) };
}

export function backtestStats(input: BtStatsInput): BtStatsView {
  const { trades, grades, breakevenR } = input;
  const snapshotOf = (t: AnalyticsTrade) => grades.get(t.id)?.snapshot ?? null;
  const figureTrade = (t: AnalyticsTrade): FigureTrade => ({
    id: t.id,
    direction: t.direction,
    openedAt: iso(t.openedAt),
    closedAt: iso(t.closedAt),
    r: t.r,
    ...(t.breakevenR !== undefined ? { breakevenR: t.breakevenR } : {}),
    snapshot: snapshotOf(t),
  });
  const following = trades.filter((t) => isRuleFollowing({ snapshot: snapshotOf(t) }));
  const discretionary = trades.filter((t) => snapshotOf(t)?.discretionary).length;
  const notGraded = trades.filter((t) => !grades.has(t.id)).length;
  const sections: BucketSection[] = [
    labelSection(following, "session", "Sessions", "Session", "By the session each trade opened in, from your settings.", (t) => t.session, input.sessionLabels ?? [], "No session", breakevenR),
    labelSection(following, "window", "Execution windows", "Window", "By the execution window each trade opened in.", (t) => t.window, input.windowLabels ?? [], "No window", breakevenR),
    // Month and Week repeat the total on a short replay; Day & Time's own hideIfSingle keeps them out then.
    ...dayTimeSections(following, breakevenR),
  ];
  const modelIds = new Set(following.flatMap((t) => (t.model ? [t.model] : [])));
  return {
    counts: {
      trades: trades.length,
      ruleFollowing: following.length,
      discretionary,
      notGraded,
      withoutR: following.filter((t) => t.r === null).length,
    },
    figures: figuresOf(following.map(figureTrade)),
    all: figuresOf((input.allTrades ?? trades).map(figureTrade)),
    curve: sequenceCurve(following.map((t) => ({ id: t.id, openedAt: iso(t.openedAt), closedAt: iso(t.closedAt), r: t.r }))).points,
    ruleSets: input.ruleSetOf ? new Set(following.flatMap((t) => input.ruleSetOf!(t.id) ?? [])).size : 0,
    sections,
    models: modelsReport(
      input.models
        .filter((m) => modelIds.has(m.id))
        .map((m) => ({
          id: m.id,
          name: m.name,
          trades: following.filter((t) => t.model === m.id),
          graded: following.flatMap((t) => {
            const g = grades.get(t.id);
            return g && g.snapshot.model.id === m.id ? [{ ...g, ...(t.breakevenR !== undefined ? { breakevenR: t.breakevenR } : {}) }] : [];
          }),
          current: m.current,
        })),
      breakevenR,
    ),
  };
}
