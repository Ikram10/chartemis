import { meanRange, reportStats, sequenceCurve, wilsonRange, type ExitReason, type GradeSnapshot, type Range, type StatTrade } from "@chartemis/core";
import { disciplineOf } from "@/lib/grading/figures";

/**
 * Backtest figures (Phase 6), shared by the 6A lab and the live pages: a set of trades in R only (a
 * backtest balance is notional), through core `reportStats` and `sequenceCurve`, and Discipline from
 * the stored snapshots. Pure; no database.
 */

export type BtSide = "backtest" | "live";

export interface BacktestTrade {
  readonly id: string;
  readonly side: BtSide;
  /** The session it belongs to; null = "No session" (a backtest trade from before 0027) or live. */
  readonly session: string | null;
  /** Its number within its session (backtest) or its set (live), from 1, in replay order (guardrail 2). */
  readonly n: number;
  readonly symbol: string;
  readonly direction: "long" | "short";
  /** ISO instants: for a backtest trade, the replayed market times. */
  readonly openedAt: string;
  readonly closedAt: string;
  /** Net R after costs; null = no R (no usable stop), counted apart, never 0R. */
  readonly r: number | null;
  /** The account's breakeven band, ±R (non-negotiable 2; Q70); ±0.1R when not given. */
  readonly breakevenR?: number;
  readonly snapshot: GradeSnapshot | null;
  /** The review's saved A+ (audit P2-4): never worked out again from the snapshot (non-negotiable 3). */
  readonly aPlus?: boolean;
  /** How its last exit happened (0032); absent or null when not named (imports, older trades). */
  readonly exitReason?: ExitReason | null;
}

export interface BtFigures {
  readonly trades: number;
  readonly netR: number;
  readonly expectancyR: number | null;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly avgWinR: number | null;
  readonly avgLossR: number | null;
  readonly maxDrawdownR: number;
  readonly discipline: number | null;
  /** Trades with an R: with none, net R and the deepest fall read "—", never 0R (non-negotiable 2). */
  readonly withR: number;
  /** Longest run of wins and of losses in replay order; a breakeven or a no-R trade neither extends nor breaks one (Q46/Q51). */
  readonly longestWins: number;
  readonly longestLosses: number;
  /** Likely ranges at 95% (from #103), from 10 trades with R; null below (feature-parity "Likely range"). Win rate as 0–100. */
  readonly winRange: Range | null;
  readonly expectancyRange: Range | null;
}

/** Fewer trades with R than this and no likely range is shown: greying already flags the figure. */
export const RANGE_MIN_TRADES = 10;

/**
 * What a set's figures read from a trade: its times, R, breakeven band and grade (groups and
 * discretionary only). A `BacktestTrade` is one; so is a Stats-tab trade from the dataset (6C).
 */
export interface FigureTrade {
  readonly id: string;
  readonly direction: "long" | "short";
  readonly openedAt: string;
  readonly closedAt: string;
  readonly r: number | null;
  readonly breakevenR?: number;
  readonly snapshot: Pick<GradeSnapshot, "groups" | "discretionary"> | null;
}

/** A trade as core stats read it: R only, $100 risk for the shape. */
const statOf = (t: FigureTrade, frictionR: number): StatTrade => {
  const r = t.r === null ? null : t.r - frictionR;
  return {
    r,
    risk: r === null ? null : 100,
    net: (r ?? 0) * 100,
    gross: (r ?? 0) * 100,
    commission: 0,
    swap: 0,
    lots: 0.5,
    pips: 0,
    direction: t.direction,
    ...(t.breakevenR !== undefined ? { breakevenR: t.breakevenR } : {}),
    openedAt: new Date(t.openedAt),
    closedAt: new Date(t.closedAt),
  };
};

/** Replay order (guardrail 2): opened, then closed, then id. */
export const byReplay = (a: Pick<FigureTrade, "id" | "openedAt" | "closedAt">, b: Pick<FigureTrade, "id" | "openedAt" | "closedAt">) => a.openedAt.localeCompare(b.openedAt) || a.closedAt.localeCompare(b.closedAt) || a.id.localeCompare(b.id);

/** A set's figures in R, after an optional friction per trade (Q178). */
export function figuresOf(trades: readonly FigureTrade[], frictionR = 0): BtFigures {
  const ordered = [...trades].sort(byReplay);
  const s = reportStats(ordered.map((t) => statOf(t, frictionR)));
  const curve = sequenceCurve(ordered.map((t) => ({ id: t.id, openedAt: t.openedAt, closedAt: t.closedAt, r: t.r })), frictionR);
  const graded = trades.flatMap((t) => (t.snapshot ? [{ snapshot: t.snapshot }] : []));
  return {
    trades: s.trades,
    netR: s.net.r ?? 0,
    expectancyR: s.expectancyR,
    winRatePct: s.winRatePct,
    profitFactor: s.profitFactor,
    wins: s.wins,
    breakevens: s.breakevens,
    losses: s.losses,
    avgWinR: s.avgWin?.r ?? null,
    avgLossR: s.avgLoss?.r ?? null,
    maxDrawdownR: curve.maxDrawdownR,
    discipline: disciplineOf(graded).score,
    withR: curve.withR,
    longestWins: s.maxConsecutiveWins,
    longestLosses: s.maxConsecutiveLosses,
    ...rangesOf(ordered, s.wins, s.wins + s.breakevens + s.losses, frictionR),
  };
}

/** Win rate over the trades with a result (as `winRatePct`), expectancy over net R per trade with R. */
function rangesOf(ordered: readonly FigureTrade[], wins: number, decided: number, frictionR: number) {
  const rs = ordered.flatMap((t) => (t.r === null ? [] : [t.r - frictionR]));
  if (rs.length < RANGE_MIN_TRADES) return { winRange: null, expectancyRange: null };
  const w = wilsonRange(wins, decided);
  return { winRange: w ? { lo: w.lo * 100, hi: w.hi * 100 } : null, expectancyRange: meanRange(rs) };
}

/** Graded on a model, not discretionary: the trades a model's figures count (Q140, Q186). */
export const isRuleFollowing = (t: Pick<FigureTrade, "snapshot">) => t.snapshot !== null && !t.snapshot.discretionary;

export interface BtSessionRow {
  readonly id: string;
  readonly name: string;
  readonly model: string;
  readonly account: string;
  readonly studiedOn: string;
  readonly range: string;
  readonly trades: number;
  readonly toGrade: number;
  readonly discretionary: number;
  /** The sample goal in trades, or null. */
  readonly goal: number | null;
  /** Where the session's page is; null = not a link (the lab's second session). */
  readonly href: string | null;
  readonly archived: boolean;
  /** Over the session's rule-following graded trades. */
  readonly figures: BtFigures;
  /** Over every trade logged in the session, graded or not (V1.2 P1): a quieter line beside the rule-following hero. */
  readonly allFigures: BtFigures;
  /**
   * Cumulative net R by trade number over the same rule-following graded trades as `figures`, in replay
   * order (guardrail 2): the session's own hunt line, drawn on the running strip as it grows.
   */
  readonly curve: readonly { readonly n: number; readonly cumR: number }[];
}

/** A session's row from its trades. */
export function sessionRowOf(s: Omit<BtSessionRow, "trades" | "toGrade" | "discretionary" | "figures" | "allFigures" | "curve">, trades: readonly BacktestTrade[]): BtSessionRow {
  const following = trades.filter(isRuleFollowing);
  return {
    ...s,
    trades: trades.length,
    toGrade: trades.filter((t) => !t.snapshot).length,
    discretionary: trades.filter((t) => t.snapshot?.discretionary).length,
    figures: figuresOf(following),
    allFigures: figuresOf(trades),
    curve: sequenceCurve(following.map((t) => ({ id: t.id, openedAt: t.openedAt, closedAt: t.closedAt, r: t.r }))).points.map((p) => ({ n: p.n, cumR: p.cumR })),
  };
}

/** Trades counted apart from every model's figures: discretionary ones (Q186), and those with no session. */
export function bucketOf(trades: readonly BacktestTrade[]): { readonly trades: number; readonly netR: number; readonly withoutR: number } {
  return {
    trades: trades.length,
    netR: trades.reduce((a, t) => a + (t.r ?? 0), 0),
    withoutR: trades.filter((t) => t.r === null).length,
  };
}

/** A rule set (cohort) as a card on /backtest: trades graded on the same rule structure (Q177, Q184). */
export interface BtCohortCard {
  readonly key: string;
  readonly hash: string;
  readonly label: string;
  /** Its model's name (the card sits under a heading that names it; screen readers hear it). */
  readonly model?: string;
  /** The day the first trade in it was graded. */
  readonly since: string;
  /** The model's current rule set (its newest grade). */
  readonly current: boolean;
  readonly figures: BtFigures;
  /** What sets it apart, in words. */
  readonly note: string;
  /** Its Stats page; null where there is none (the 6A lab). */
  readonly statsHref?: string | null;
  /** Compare it with live; null until Compare is built (6C-ii). */
  readonly compareHref?: string | null;
}
