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
import { tagLabel } from "@/lib/tags/label";
import { bucketBy, EXIT_REASONS, sequenceCurve, tagsIn, type AnalyticsTrade, type ExitReason, type SequencePoint } from "@chartemis/core";
import type { GradedItem } from "@/lib/grading/figures";
import { dayTimeSections, gradeSections, repBucket, symbolSections, type BucketSection } from "@/lib/reports/buckets";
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
  /** Each trade's typed MAE and MFE in R of its stop (audit P0-7); null when not recorded. */
  readonly excursionOf?: (tradeId: string) => { readonly mae: number; readonly mfe: number } | null;
  /** Your sessions and execution windows in your order, so empty ones read as gaps; trades' own labels follow. */
  readonly sessionLabels?: readonly string[];
  readonly windowLabels?: readonly string[];
  /** Each graded trade's rule set (`rule_hash` with its model), to say when a set pools several; absent = not known. */
  readonly ruleSetOf?: (tradeId: string) => string | null;
  /** Your Setups category (its id and name), for the Setups section; absent = no section (V1.2 P1). */
  readonly setups?: { readonly id: string; readonly label: string };
  /** How each trade's last exit happened (0032); absent = no Exit section. */
  readonly exitReasonOf?: (tradeId: string) => ExitReason | null;
}

/** One cell of the instrument × session grid: rule-following trades, net R over those with R. */
export interface GridCell {
  readonly trades: number;
  readonly withR: number;
  readonly netR: number;
}

/** Where the edge lives: each instrument against each session you trade (V1.2 P1). */
export interface BtGrid {
  readonly rows: readonly string[];
  readonly columns: readonly string[];
  /** By row, then column; a missing cell has no trades. */
  readonly cells: Readonly<Record<string, Readonly<Record<string, GridCell>>>>;
}

/** Each exit reason's words on the Stats tab; a Record, so a new reason in core can't be left out. */
const EXIT_LABELS: Record<ExitReason, string> = { target: "At target", stop: "At stop", entry: "At entry", manual: "Own exit price" };
/** In the order a trade closes, every reason shown (an empty "At entry" row answers "no scratches"). */
export const EXIT_ORDER: readonly { readonly key: ExitReason; readonly label: string; readonly always: true }[] = EXIT_REASONS.map((key) => ({ key, label: EXIT_LABELS[key], always: true }));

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
  /** Instruments, sessions, setups, long vs short, exits, execution windows, then Day & Time (setups and exits only when the set has them). */
  readonly sections: readonly BucketSection[];
  /** Instrument × session; null with fewer than two instruments or two sessions (it would repeat a section). */
  readonly grid: BtGrid | null;
  /** The model's figures, Discipline and each rule's follow rate and cost. */
  readonly models: readonly ModelReportLine[];
  /** How far the rule-following trades ran, from typed MAE and MFE (audit P0-7); null when none has both. */
  readonly excursion: BtExcursion | null;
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

/** Instrument × session over the rule-following trades: rows most traded first, columns in your session order. */
function gridOf(trades: readonly AnalyticsTrade[], order: readonly string[]): BtGrid | null {
  const cells: Record<string, Record<string, GridCell>> = {};
  const count = new Map<string, number>();
  const sessions = new Set<string>();
  for (const t of trades) {
    const col = t.session ?? "No session";
    sessions.add(col);
    count.set(t.symbol, (count.get(t.symbol) ?? 0) + 1);
    const row = (cells[t.symbol] ??= {});
    const c = row[col] ?? { trades: 0, withR: 0, netR: 0 };
    row[col] = { trades: c.trades + 1, withR: c.withR + (t.r === null ? 0 : 1), netR: c.netR + (t.r ?? 0) };
  }
  if (count.size < 2 || sessions.size < 2) return null;
  const rows = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b));
  const columns = [...order.filter((x) => sessions.has(x)), ...[...sessions].filter((x) => !order.includes(x)).sort((a, b) => (a === "No session" ? 1 : b === "No session" ? -1 : a.localeCompare(b)))];
  return { rows, columns, cells };
}

export interface BtExcursion {
  /** Rule-following trades with MAE, MFE and R. */
  readonly trades: number;
  /** Mean MFE and MAE, in R of the stop distance; MAE shown negative (against you). */
  readonly mfeR: number;
  readonly maeR: number;
  /** Winners only: the mean share of the MFE their R kept (after costs); null with no winner. */
  readonly kept: number | null;
  readonly winners: number;
}

/** MAE and MFE over the trades that have both and an R (pure). */
export function excursionFigures(
  /** MAE and MFE as core `excursionInR` gives them: distances from entry in R, both ≥ 0. */
  rows: readonly { readonly r: number | null; readonly mae: number; readonly mfe: number; readonly breakevenR?: number }[],
  breakevenR: number,
): BtExcursion | null {
  const known = rows.filter((x): x is { r: number; mae: number; mfe: number; breakevenR?: number } => x.r !== null);
  if (!known.length) return null;
  const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  // Each trade's own breakeven band decides a winner, as its stored result does.
  const winners = known.filter((x) => x.r > (x.breakevenR ?? breakevenR) && x.mfe > 0);
  return {
    trades: known.length,
    mfeR: mean(known.map((x) => x.mfe)),
    maeR: -mean(known.map((x) => x.mae)),
    kept: winners.length ? mean(winners.map((x) => Math.min(1, x.r / x.mfe))) : null,
    winners: winners.length,
  };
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
  const setups = input.setups;
  const exitOf = input.exitReasonOf;
  const setupOf = (t: AnalyticsTrade) => (setups ? tagsIn(t, setups.id).sort().map((v) => tagLabel(v)).join(" + ") || null : null);
  // Left out when nothing in the set carries one (an imported session never names its exits, 0032).
  const showSetups = !!setups && following.some((t) => setupOf(t) !== null);
  const showExit = !!exitOf && following.some((t) => exitOf(t.id) !== null);
  // Where the edge lives first (instrument, session, then the grid between them and setup), then the slicing.
  const sections: BucketSection[] = [
    ...symbolSections(following, breakevenR),
    // Process vs outcome (Ikram, 11 Dec 2026): what keeping your rules earned, and the wins they didn't. Every trade here is graded.
    ...gradeSections(following, breakevenR, { notGraded: false }),
    labelSection(following, "session", "Sessions", "Session", "By the session each trade opened in, from your settings.", (t) => t.session, input.sessionLabels ?? [], "No session", breakevenR),
    // A trade with several setups tags sits in one bucket named by all of them, so no trade counts twice.
    ...(showSetups ? [labelSection(following, "setups", setups!.label, "Setup", `By the ${setups!.label} tags given at grading; a trade with several counts once, under the combination.`, setupOf, [], "No setup tag", breakevenR)] : []),
    labelSection(following, "side", "Long vs short", "Side", "By the trade's direction.", (t) => (t.direction === "short" ? "Short" : "Long"), ["Long", "Short"], "—", breakevenR),
    // How the trade closed (0032): "at entry" losses are scratches, apart from full stops.
    ...(showExit
      ? [
          {
            id: "exit",
            title: "Exit",
            column: "Exit",
            description: "How the last exit happened: at target, at stop, at entry, or a price you typed.",
            buckets: bucketBy(following, EXIT_ORDER, (t) => exitOf!(t.id), { breakevenR, noneLabel: "Not recorded (imported)" }).map(repBucket),
          },
        ]
      : []),
    labelSection(following, "window", "Execution windows", "Window", "By the execution window each trade opened in.", (t) => t.window, input.windowLabels ?? [], "No window", breakevenR),
    // Month and Week repeat the total on a short replay; Day & Time's own hideIfSingle keeps them out then.
    // Time of day keeps only the hours (and slots) traded (V1.2 P2-c): a replay of one session is a few rows, not 24.
    ...dayTimeSections(following, breakevenR).map((sec) => (sec.id === "time" ? tradedOnly(sec) : sec)),
  ];
  const grid = gridOf(following, input.sessionLabels ?? []);
  const modelIds = new Set(following.flatMap((t) => (t.model ? [t.model] : [])));
  const excursion = input.excursionOf
    ? excursionFigures(
        following.flatMap((t) => {
          const x = input.excursionOf!(t.id);
          return x ? [{ r: t.r, mae: x.mae, mfe: x.mfe, ...(t.breakevenR !== undefined ? { breakevenR: t.breakevenR } : {}) }] : [];
        }),
        breakevenR,
      )
    : null;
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
    grid,
    excursion,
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

/** A section without its empty buckets, in every variant; "No trades" rows say nothing on a short replay. */
export function tradedOnly(section: BucketSection): BucketSection {
  const keep = (bs: BucketSection["buckets"]) => bs.filter((b) => b.trades > 0);
  return { ...section, buckets: keep(section.buckets), variants: section.variants?.map((v) => ({ ...v, buckets: keep(v.buckets) })) };
}
