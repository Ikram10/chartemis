/**
 * Design fixture month. Used by every /lab screen. The tables in docs/design/fixtures.md are
 * generated from this file, and fixtures.test.ts checks the doc against it.
 *
 * Account: FTMO 100k · Challenge (Evaluation), USD, start 2 Nov 2026, initial $100,000.
 * "Today" = Thu 19 Nov 2026, 10:48 UK.
 *
 * Each trade is stored as prices and exits; size, costs and R are computed here, the same way
 * fixtures.md describes (Ikram, 17 Nov 2026):
 * - lots = the lesser of $1,000 and (balance before the trade × 1%), ÷ (stop pips × pip value),
 *   rounded DOWN to 0.01 (risk_management.md §1: 1% is a maximum), so risk never exceeds 1%;
 * - commission $5 per lot round turn, swap $0;
 * - R = net ÷ trade risk through `computeR` in packages/core, kept unrounded. Totals add up the
 *   unrounded R and round only for display.
 */

import { computeR, isBreakeven } from "@chartemis/core";
import { roundTo } from "@/lib/format";
import { hardRuleFor, type FixtureAutoFail } from "./fixture-review";
import { LAB_PIP_SIZE, labPipValue } from "./trading-settings";

export type FixtureModel = "SLQ" | "Traditional SMC" | "SMC 2.0";
export type FixturePair = "EUR/USD" | "USD/CAD";
export type ExitKind = "Stop" | "Target" | "Breakeven stop" | "Manual close" | "Partial at 5R" | "Trailed stop";

const PIP = LAB_PIP_SIZE;
const RISK_PCT = 0.01;
/** The fixture month risks $1,000 a trade, or less when 1% of the balance is less (Ikram, 17 Nov 2026). */
const MAX_RISK_USD = 1_000;
const COMMISSION_PER_LOT = 5;
export const STARTING_BALANCE = 100_000;

/** Each model's current version. Every fixture review was graded on it (Ikram, 21 Nov 2026: no earlier version in the lab). */
export const MODEL_VERSION_ID: Readonly<Record<FixtureModel, string>> = { SLQ: "slq-v1", "Traditional SMC": "traditional-smc-v1", "SMC 2.0": "smc-2-0-v1" };

/** One exit fill. `atR` is the price distance from entry in stop distances (−1 = the stop, 0 = entry). */
interface ExitInput {
  readonly atR: number;
  /** Share of the position closed here; the last exit takes whatever lots remain. */
  readonly share: number;
  readonly time: string;
  readonly kind: ExitKind;
}

interface TradeInput {
  readonly day: string;
  readonly time: string;
  readonly pair: FixturePair;
  readonly direction: "Long" | "Short";
  readonly model: FixtureModel;
  readonly setup: string;
  readonly window: string;
  readonly entry: number;
  readonly stop: number;
  readonly exits: readonly ExitInput[];
  readonly stars: number | null;
  readonly failedStars?: readonly number[];
  readonly ruleBreak?: boolean;
  /** The automatic fail, by the Mistakes tag its hard rule adds (audit_rubric §1). */
  readonly autoFail?: FixtureAutoFail | null;
}

export interface FixtureExit {
  readonly price: number;
  readonly lots: number;
  readonly time: string;
  readonly kind: ExitKind;
}

export interface FixtureTrade {
  /** Open time, UK wall clock, ISO local form. */
  readonly openedAt: string;
  readonly day: string;
  readonly time: string;
  readonly closedAt: string;
  readonly pair: FixturePair;
  readonly direction: "Long" | "Short";
  readonly model: FixtureModel;
  readonly setup: string;
  readonly window: string;
  readonly entry: number;
  readonly stop: number;
  /** The model's minimum reward: 2R for SLQ, 5R for Traditional SMC and SMC 2.0 (risk_management.md §2). */
  readonly target: number;
  readonly stopPips: number;
  readonly lots: number;
  readonly exits: readonly FixtureExit[];
  readonly risk: number;
  readonly gross: number;
  readonly commission: number;
  readonly net: number;
  readonly balanceAfter: number;
  /** Net R, after commission and swap. Unrounded. */
  readonly r: number;
  /** Gross price move in pips, lot-weighted across exits (before costs). */
  readonly pips: number;
  /** Minutes from open to the last exit. */
  readonly durationMin: number;
  /** Stars passed out of five; null when unreviewed. */
  readonly stars: number | null;
  readonly failedStars: readonly number[];
  readonly autoFail: FixtureAutoFail | null;
  readonly ruleBreak: boolean;
  readonly reviewed: boolean;
  /** The model version the review was graded on (reviews keep their version); null when unreviewed. */
  readonly versionId: string | null;
}

const cents = (n: number) => roundTo(n, 2);
const fivePlaces = (n: number) => Math.round(n * 1e5) / 1e5;
const floorLots = (n: number) => Math.floor(n * 100 + 1e-9) / 100;
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return h * 60 + m;
};

function build(inputs: readonly TradeInput[]): FixtureTrade[] {
  let balance = STARTING_BALANCE;
  return inputs.map((t) => {
    const sign = t.direction === "Long" ? 1 : -1;
    const distance = Math.abs(t.entry - t.stop);
    const stopPips = Math.round(distance / PIP * 10) / 10;
    const pipValue = labPipValue(t.pair, t.pair === "USD/CAD" ? t.entry : undefined);
    const lots = floorLots(Math.min(MAX_RISK_USD, balance * RISK_PCT) / (stopPips * pipValue));
    const minR = t.model === "SLQ" ? 2 : 5;

    let remaining = lots;
    const exits = t.exits.map((e, i) => {
      const last = i === t.exits.length - 1;
      const exitLots = last ? cents(remaining) : floorLots(lots * e.share);
      remaining = cents(remaining - exitLots);
      return { price: fivePlaces(t.entry + sign * e.atR * distance), lots: exitLots, time: e.time, kind: e.kind };
    });

    const gross = cents(exits.reduce((sum, e) => sum + (sign * (e.price - t.entry)) / PIP * e.lots * pipValue, 0));
    const commission = cents(lots * COMMISSION_PER_LOT);
    const result = computeR({
      direction: t.direction === "Long" ? "long" : "short",
      entry: t.entry,
      stop: t.stop,
      lots,
      pipSize: PIP,
      pipValuePerLot: pipValue,
      grossPnl: gross,
      commission,
      swap: 0,
    });
    if (result.kind !== "ok") throw new Error(`${t.day}: fixture trade has no usable stop`);
    // The model must have the hard rule (dual sweep is not one of Traditional SMC's).
    if (t.autoFail) hardRuleFor(t.model, t.autoFail);
    balance = cents(balance + result.netPnl);

    return {
      openedAt: `2026-11-${t.day.split(" ")[0]!.padStart(2, "0")}T${t.time}`,
      day: t.day,
      time: t.time,
      closedAt: exits.at(-1)!.time,
      pair: t.pair,
      direction: t.direction,
      model: t.model,
      setup: t.setup,
      window: t.window,
      entry: t.entry,
      stop: t.stop,
      target: fivePlaces(t.entry + sign * minR * distance),
      stopPips,
      lots,
      exits,
      risk: cents(result.risk),
      gross,
      commission,
      net: cents(result.netPnl),
      balanceAfter: balance,
      r: result.r,
      pips: exits.reduce((sum, e) => sum + ((sign * (e.price - t.entry)) / PIP) * e.lots, 0) / lots,
      durationMin: minutes(exits.at(-1)!.time) - minutes(t.time),
      stars: t.stars,
      failedStars: t.failedStars ?? [],
      autoFail: t.autoFail ?? null,
      ruleBreak: t.ruleBreak ?? false,
      reviewed: t.stars !== null,
      versionId: t.stars !== null ? MODEL_VERSION_ID[t.model] : null,
    };
  });
}

const one = (atR: number, time: string, kind: ExitKind): readonly ExitInput[] => [{ atR, share: 1, time, kind }];
/** 50% at 5R, the rest on the stop trailed behind M15 structure after the partial (playbook §6). */
const partial = (partialTime: string, trailAtR: number, time: string): readonly ExitInput[] => [
  { atR: 5, share: 0.5, time: partialTime, kind: "Partial at 5R" },
  { atR: trailAtR, share: 0.5, time, kind: "Trailed stop" },
];

export const FIXTURE_TRADES: readonly FixtureTrade[] = build([
  { day: "2 Nov", time: "07:22", pair: "USD/CAD", direction: "Short", model: "SLQ", setup: "slq london sweep asia", window: "7 - 8am", entry: 1.3924, stop: 1.3934, exits: one(1, "08:41", "Manual close"), stars: 4, failedStars: [5] },
  { day: "3 Nov", time: "13:40", pair: "EUR/USD", direction: "Short", model: "SLQ", setup: "slq lull sweep london", window: "1 - 2pm", entry: 1.0866, stop: 1.0874, exits: one(-1, "13:52", "Stop"), stars: 3, failedStars: [2, 4], ruleBreak: true },
  { day: "5 Nov", time: "08:31", pair: "EUR/USD", direction: "Long", model: "Traditional SMC", setup: "london sweep asia", window: "8 - 9am", entry: 1.08315, stop: 1.08215, exits: partial("10:12", 3, "11:06"), stars: 5 },
  { day: "6 Nov", time: "12:47", pair: "USD/CAD", direction: "Long", model: "Traditional SMC", setup: "ny sweep london", window: "12 - 1pm", entry: 1.3901, stop: 1.3889, exits: one(0, "14:38", "Breakeven stop"), stars: 5 },
  { day: "9 Nov", time: "08:14", pair: "EUR/USD", direction: "Short", model: "SLQ", setup: "slq london sweep asia", window: "8 - 9am", entry: 1.0854, stop: 1.0864, exits: one(-1, "08:33", "Stop"), stars: 5 },
  { day: "11 Nov", time: "14:22", pair: "EUR/USD", direction: "Long", model: "SLQ", setup: "slq ny sweep london", window: "2 - 3pm", entry: 1.0812, stop: 1.07995, exits: one(0, "14:58", "Breakeven stop"), stars: 4, failedStars: [5] },
  { day: "12 Nov", time: "07:51", pair: "USD/CAD", direction: "Short", model: "Traditional SMC", setup: "london sweep asia", window: "7 - 8am", entry: 1.39385, stop: 1.39485, exits: partial("09:25", 3.5, "10:20"), stars: 5 },
  { day: "13 Nov", time: "09:05", pair: "EUR/USD", direction: "Short", model: "SMC 2.0", setup: "smc 2.0 m5 liquidation", window: "9 - 10am", entry: 1.0847, stop: 1.0855, exits: one(0, "09:51", "Breakeven stop"), stars: 5 },
  { day: "16 Nov", time: "12:36", pair: "EUR/USD", direction: "Long", model: "SLQ", setup: "slq ny sweep london", window: "12 - 1pm", entry: 1.0831, stop: 1.0821, exits: one(-1, "12:59", "Stop"), stars: 4, failedStars: [2], ruleBreak: true, autoFail: "no dxy confirmation" },
  { day: "17 Nov", time: "13:18", pair: "USD/CAD", direction: "Long", model: "Traditional SMC", setup: "ny sweep london", window: "1 - 2pm", entry: 1.3887, stop: 1.3875, exits: partial("14:40", 3, "15:21"), stars: 5 },
  { day: "18 Nov", time: "08:20", pair: "EUR/USD", direction: "Long", model: "SMC 2.0", setup: "smc 2.0 m5 liquidation", window: "8 - 9am", entry: 1.08205, stop: 1.08125, exits: one(-1, "08:36", "Stop"), stars: 5 },
  { day: "19 Nov", time: "08:42", pair: "EUR/USD", direction: "Short", model: "SLQ", setup: "slq london sweep asia", window: "8 - 9am", entry: 1.08425, stop: 1.08525, exits: one(2, "09:57", "Target"), stars: null },
]);

/** The "Derived" line of fixtures.md, as stated there. The tests recompute every figure from the trades. */
export const FIXTURE_SUMMARY = {
  trades: 12,
  netR: 10.57,
  netUsd: 10554.45,
  endBalance: 110554.45,
  wins: 5,
  breakevens: 3,
  losses: 4,
  winRatePct: 42,
  profitFactor: 3.54,
  avgR: 0.88,
  avgWinR: 2.99,
  avgLossR: -1.06,
  ruleBreaks: 2,
  ruleBreakCostR: -2.11,
  deepestDrawdownR: -1.15,
  starPassRatesPct: [100, 82, 100, 91, 82],
  disciplineScore: 91,
  journalingStreakDays: 13,
} as const;

/** Running total of net R after each trade, from a zero origin, for the cumulative chart. Unrounded. */
export function cumulativeR(trades: readonly FixtureTrade[] = FIXTURE_TRADES) {
  let total = 0;
  const points = trades.map((t) => {
    total += t.r;
    return { day: t.day, r: t.r, cumulative: total };
  });
  return [{ day: "Start", r: 0, cumulative: 0 }, ...points];
}

/** Net R (unrounded sum) and trade count, for one model or the whole month. */
export function rByModel(model?: FixtureModel, trades: readonly FixtureTrade[] = FIXTURE_TRADES) {
  const picked = model ? trades.filter((t) => t.model === model) : trades;
  return { r: picked.reduce((sum, t) => sum + t.r, 0), trades: picked.length };
}

/** Average winning R ÷ average losing R, from unrounded R (breakevens left out). */
export function avgWinLossRatio(trades: readonly FixtureTrade[] = FIXTURE_TRADES) {
  const wins = trades.filter((t) => t.r > 0 && !isBreakeven(t.r)).map((t) => t.r);
  const losses = trades.filter((t) => t.r < 0 && !isBreakeven(t.r)).map((t) => t.r);
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  return avg(wins) / Math.abs(avg(losses));
}

/** A trade's net result in every view-mode unit (R and $ net of costs, pips gross). */
export const amountOf = (t: FixtureTrade) => ({ r: t.r, usd: t.net, pips: t.pips });

/**
 * Start My Day for "today" (Thu 19 Nov, 10:48 UK), from fixtures.md (Ikram, 18 Nov 2026):
 * the plan was finished at 07:12 and the trading session is open.
 */
export const FIXTURE_RITUAL = {
  stages: [
    { id: "planning", label: "Planning", state: "done", at: "07:12" },
    { id: "trading", label: "Trading", state: "current", at: null },
    { id: "import", label: "Import", state: "todo", at: null },
    { id: "review", label: "Review", state: "todo", at: null },
    { id: "recap", label: "Recap", state: "todo", at: null },
  ],
} as const;

/**
 * Progress Tracker for "today" (19 Nov, 10:48) from fixtures.md: 4 met of 4 decided (journal late), 1 open. The rules
 * are the master-plan §4 seeds; "open" means it cannot be decided before the day ends.
 */
export const FIXTURE_PROGRESS_TODAY = [
  // Plan first saved 07:12, first entry 08:42: a late pass (Ikram, 22 Nov 2026, Q72).
  { rule: "Journal by 07:00", state: "met" },
  { rule: "Playbook match", state: "met" },
  { rule: "Stop-loss match", state: "met" },
  { rule: "Max loss per trade", state: "met" },
  { rule: "Max loss per day", state: "open" },
  // Reflect (audit P1-3): open until the day is closed on Today → Close.
  { rule: "Day closed", state: "open" },
] as const;
