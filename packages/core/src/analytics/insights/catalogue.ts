/**
 * The insights catalogue (Phase 5E, docs/phases/phase-5.md; feature-parity §10).
 *
 * Fill-based insights only: each is a deterministic rule over closed trades, their fills and (where
 * typed) MAE / MFE. Price-path insights (green to breakeven, green to red, red to green, most time in
 * drawdown, not strong) wait for price data in V2 and are not listed here.
 *
 * The thresholds are app constants proposed at Checkpoint A (TradeZella's are undocumented), not a
 * user's trading rules: the daily stop and the perfect day come from the user's own settings.
 */

export type InsightLevel = "trade" | "day";
/** warning = ochre, positive = laurel, info = moonlight. Never gold. */
export type InsightTone = "warning" | "positive" | "info";
/** What an insight needs beyond the trade's fills. */
export type InsightNeeds = "fills" | "history" | "mfe" | "mae" | "daily-stop" | "progress";

export const TRADE_INSIGHT_KEYS = [
  "exceeded-average-hold",
  "held-loser-long",
  "loss-streak-short-gap",
  "scale-in",
  "scale-out",
  "unusual-volume",
  "peak-above-average-win",
  "maximise-profit",
  "no-drawdown",
  "drawdown-exceeds-profit",
  "drawdown-vs-profit-positive",
] as const;

export const DAY_INSIGHT_KEYS = [
  "average-loss-exceeds-average-win",
  "deep-in-drawdown",
  "flip-flop-red",
  "flip-flop-green",
  "gave-back-peak",
  "high-conviction",
  "overconfidence",
  "overtrading",
  "unusual-trade-count",
  "patience-paid-off",
  "perfect-day",
  "revenge-cycle",
  "tilt-session",
  "left-money-on-table",
  "low-efficiency",
] as const;

export type TradeInsightKey = (typeof TRADE_INSIGHT_KEYS)[number];
export type DayInsightKey = (typeof DAY_INSIGHT_KEYS)[number];
export type InsightKey = TradeInsightKey | DayInsightKey;

export interface InsightMeta {
  readonly key: InsightKey;
  readonly level: InsightLevel;
  readonly label: string;
  readonly tone: InsightTone;
  readonly needs: readonly InsightNeeds[];
}

const meta = (key: InsightKey, level: InsightLevel, label: string, tone: InsightTone, needs: readonly InsightNeeds[] = ["fills"]): InsightMeta => ({ key, level, label, tone, needs });

export const INSIGHTS: Readonly<Record<InsightKey, InsightMeta>> = {
  "exceeded-average-hold": meta("exceeded-average-hold", "trade", "Exceeded average hold time", "info", ["fills", "history"]),
  "held-loser-long": meta("held-loser-long", "trade", "Held loser long", "warning", ["fills", "history"]),
  "loss-streak-short-gap": meta("loss-streak-short-gap", "trade", "Loss streak, short gap", "warning"),
  "scale-in": meta("scale-in", "trade", "Scale in", "info"),
  "scale-out": meta("scale-out", "trade", "Scale out", "info"),
  "unusual-volume": meta("unusual-volume", "trade", "Unusual volume", "info", ["fills", "history"]),
  "peak-above-average-win": meta("peak-above-average-win", "trade", "Peak above average win, closed below", "warning", ["mfe", "history"]),
  "maximise-profit": meta("maximise-profit", "trade", "Maximise your profit", "info", ["mfe"]),
  "no-drawdown": meta("no-drawdown", "trade", "No drawdown", "positive", ["mae"]),
  "drawdown-exceeds-profit": meta("drawdown-exceeds-profit", "trade", "Drawdown exceeds profit", "warning", ["mae"]),
  "drawdown-vs-profit-positive": meta("drawdown-vs-profit-positive", "trade", "Small drawdown for the profit", "positive", ["mae"]),
  "average-loss-exceeds-average-win": meta("average-loss-exceeds-average-win", "day", "Average loss exceeds average win", "warning"),
  "deep-in-drawdown": meta("deep-in-drawdown", "day", "Deep in drawdown", "warning", ["fills", "daily-stop"]),
  "flip-flop-red": meta("flip-flop-red", "day", "Flip-flop, ended red", "warning"),
  "flip-flop-green": meta("flip-flop-green", "day", "Flip-flop, ended green", "info"),
  "gave-back-peak": meta("gave-back-peak", "day", "Gave back peak profit", "warning"),
  "high-conviction": meta("high-conviction", "day", "High conviction", "info", ["fills", "history"]),
  overconfidence: meta("overconfidence", "day", "Overconfidence", "warning"),
  overtrading: meta("overtrading", "day", "Overtrading vs 60-day average", "warning", ["fills", "history"]),
  "unusual-trade-count": meta("unusual-trade-count", "day", "Unusual number of trades", "info", ["fills", "history"]),
  "patience-paid-off": meta("patience-paid-off", "day", "Patience paid off", "positive", ["fills", "history"]),
  "perfect-day": meta("perfect-day", "day", "Perfect day", "positive", ["progress"]),
  "revenge-cycle": meta("revenge-cycle", "day", "Revenge cycle", "warning"),
  "tilt-session": meta("tilt-session", "day", "Tilt session", "warning"),
  "left-money-on-table": meta("left-money-on-table", "day", "Left money on the table", "info", ["mfe"]),
  "low-efficiency": meta("low-efficiency", "day", "Low efficiency", "warning", ["mfe"]),
};

/** The proposed thresholds (Checkpoint A, applied until Ikram decides). */
export const INSIGHT_THRESHOLDS = {
  /** History an average reads: closed trades in this many days before the trade's (or day's) day. */
  baselineDays: 60,
  /** Below this many history trades, comparisons with your average are skipped. */
  baselineMinTrades: 10,
  /** Exceeded average hold time: hold ≥ this × your average hold. */
  holdMultiple: 2,
  /** Held loser long: a loss held ≥ this × your average winner's hold. */
  loserHoldMultiple: 1.5,
  /** Loss streak, short gap: a loss opened within this many minutes of the previous loss closing. */
  lossGapMin: 15,
  /** Unusual volume: lots ≥ high × or ≤ low × your average lots. */
  volumeHigh: 1.5,
  volumeLow: 0.5,
  /** Maximise your profit: a winner kept less than this share of its MFE (gross R ÷ MFE in R). */
  captureMin: 0.5,
  /** Small drawdown for the profit: a winner whose MAE in R is at most this share of its net R. */
  maeShareOfProfit: 0.5,
  /** Deep in drawdown: the day's worst realised dip reached this share of your daily stop. */
  deepDrawdownShare: 0.75,
  /** Flip-flop: the day's realised result (after each exit) changed sign at least this many times. */
  flipFlopCrossings: 2,
  /** Gave back peak profit: a realised peak of at least this many R, then at least this share given back. */
  peakMinR: 1,
  giveBackShare: 0.5,
  /** High conviction: the day's average lots ≥ this × your average lots. */
  convictionMultiple: 1.5,
  /** Overconfidence: the next trade after a win, the same day, sized up by at least this factor. */
  sizeUpAfterWin: 1.25,
  /** Overtrading: trades in the day ≥ this × your average per trading day. */
  overtradingMultiple: 2,
  /** Unusual number of trades: ≥ average + this many standard deviations… */
  unusualSd: 2,
  /** …or a single trade when your average is at least this many. */
  unusualLowAverage: 3,
  /** Revenge cycle: a larger trade opened within this many minutes of a loss closing. */
  revengeGapMin: 15,
  /** Tilt session: this many losses closed within… */
  tiltLosses: 3,
  /** …this many minutes. */
  tiltWindowMin: 60,
  /** Left money on the table: the day's winners kept less than this share of their MFE… */
  dayCaptureMin: 0.5,
  /** …low efficiency below this share (replaces Left money on the table). */
  dayCaptureLow: 0.33,
} as const;

export type InsightThresholds = { readonly [K in keyof typeof INSIGHT_THRESHOLDS]: number };
