/**
 * The 6C Stats tab on the 6A lab backtest (fixtures.md "Backtest"): each sample trade as the backtest
 * dataset would read it (session and execution window derived from its open time on the London/NY FX
 * template, day keys in Europe/London, R only with a notional $100 risk), through the same
 * `backtestStats` as the app. No database.
 */
import { cohorts, currentCohort, dateKeyIn, ruleHash, executionWindowAt, sessionAt, TRADING_TEMPLATE_LONDON_NY, wallTime, type AnalyticsTrade } from "@chartemis/core";
import type { GradedItem } from "@/lib/grading/figures";
import { letterOfSnapshot } from "@/lib/grading/view";
import { backtestStats, type BtStatsInput, type BtStatsView } from "@/lib/backtest/stats";
import { BACKTEST_TRADES, CURRENT_RULE_IDS, type BtTrade } from "./backtest-data";
import { GRADING_LIBRARY } from "./grading-lab";

const SETTINGS = TRADING_TEMPLATE_LONDON_NY;
const ZONE = SETTINGS.timeZone;

/** The template's Setups category, and the sample setup each graded trade was tagged with (V1.2 P1). */
const SETUPS = GRADING_LIBRARY.find((c) => c.kind === "setups")!;
function setupOf(t: BtTrade, session: string | null): string | null {
  if (!t.snapshot) return null;
  const want = session === "New York" ? "slq ny sweep london" : t.n % 3 === 0 ? "slq frankfurt sweep asia" : "slq london sweep asia";
  return SETUPS.tags.some((x) => x.value === want) ? want : null;
}

/** A lab trade as the dataset reads a trade (AnalyticsTrade). */
export function analyticsOf(t: BtTrade): AnalyticsTrade & { readonly exitReason: BtTrade["exitReason"] } {
  const openedAt = new Date(t.openedAt);
  const closedAt = new Date(t.closedAt);
  const open = wallTime(openedAt, ZONE);
  const s = t.snapshot;
  const session = sessionAt(openedAt, SETTINGS)?.label ?? null;
  const setup = setupOf(t, session);
  return {
    id: t.id,
    r: t.r,
    risk: 100,
    net: t.r * 100,
    gross: t.r * 100,
    commission: 0,
    swap: 0,
    lots: 0.5,
    pips: 0,
    direction: t.direction,
    openedAt,
    closedAt,
    plannedR: null,
    symbol: t.symbol,
    day: dateKeyIn(closedAt, ZONE),
    opened: { day: dateKeyIn(openedAt, ZONE), weekday: (open.weekday + 6) % 7, hour: open.hour, minute: open.minute },
    model: s?.model.id ?? null,
    discretionary: s?.discretionary ?? false,
    session,
    window: executionWindowAt(openedAt, SETTINGS)?.label ?? null,
    tags: setup ? [{ category: SETUPS.id, value: setup }] : [],
    exitReason: t.exitReason ?? null,
    graded: s !== null,
    ruleBreak: s?.verdict === "rule-break",
    hardRuleMissed: s?.groups.some((g) => g.rules.some((r) => r.kind === "hard" && r.result === "missed")) ?? false,
    // A+ is stored on the review row (the sample's saved flag), and the letter from it (Q80 on no R).
    aPlus: !!t.aPlus,
    letter: s ? letterOfSnapshot(s, !!t.aPlus, t.r === null) : null,
  };
}

const SLQ_ID = BACKTEST_TRADES[0]!.snapshot!.model.id;

/** The lab Stats input for a set of sample trades. */
export function labStatsInput(trades: readonly BtTrade[]): BtStatsInput {
  return {
    trades: trades.map(analyticsOf),
    grades: new Map(trades.flatMap((t): [string, GradedItem][] => (t.snapshot ? [[t.id, { snapshot: t.snapshot }]] : []))),
    models: [{ id: SLQ_ID, name: "SLQ", current: CURRENT_RULE_IDS }],
    breakevenR: 0.1,
    sessionLabels: SETTINGS.sessions.map((s) => s.label),
    windowLabels: SETTINGS.executionWindows.map((w) => w.label),
    ruleSetOf: (id) => {
      const s = trades.find((t) => t.id === id)?.snapshot;
      return s ? `${s.model.id}:${ruleHash(s)}` : null;
    },
    setups: { id: SETUPS.id, label: SETUPS.label },
    exitReasonOf: (id) => trades.find((t) => t.id === id)?.exitReason ?? null,
    excursionOf: (id) => {
      const n = trades.findIndex((t) => t.id === id);
      return n < 0 ? null : labExcursion(trades[n]!.r, n);
    },
  };
}

/**
 * A sample MAE and MFE in R for the lab (audit P0-7): made up from the trade's R and its place, so the
 * Stats card can be seen; every third trade has none, as a replay with some left blank.
 */
export function labExcursion(r: number, n: number): { readonly mae: number; readonly mfe: number } | null {
  if (n % 3 === 2) return null;
  // As core `excursionInR` gives them: distances from entry in R, both ≥ 0.
  return { mae: r < 0 ? 0.05 - r : 0.2 + (n % 4) * 0.15, mfe: Math.max(r, 0) + 0.4 + (n % 3) * 0.5 };
}

/** The lab library's Setups category, as the live page passes its own (V1.2 P1). */
export const LAB_SETUPS = { id: SETUPS.id, label: SETUPS.label };

export const labSessionStats = (session: "jan" | "mar" | "may"): BtStatsView => backtestStats(labStatsInput(BACKTEST_TRADES.filter((t) => t.session === session)));

/** The sample backtest's cohorts (model SLQ): oldest first. */
export const LAB_COHORTS = cohorts(BACKTEST_TRADES);
export const LAB_CURRENT_COHORT = currentCohort(LAB_COHORTS, SLQ_ID)!;
export { SLQ_ID as LAB_SLQ_ID };

/** A cohort's Stats by its hash; the current one when the hash isn't one of them. */
export function labCohortStats(hash: string | undefined): { readonly hash: string; readonly view: BtStatsView } {
  const c = LAB_COHORTS.cohorts.find((x) => x.hash === hash) ?? LAB_CURRENT_COHORT;
  return { hash: c.hash, view: backtestStats(labStatsInput(c.trades)) };
}

export { ZONE as LAB_ZONE };
