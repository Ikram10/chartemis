/**
 * The insights catalogue (Phase 5E, docs/phases/phase-5.md; feature-parity §10).
 *
 * Fill-based insights only: each is a deterministic rule over closed trades, their fills and (where
 * typed) MAE / MFE. Price-path insights (green to breakeven, green to red, red to green, most time in
 * drawdown, not strong) wait for price data in V2 and are not listed here.
 *
 * Labels are Chartemis's own plain words (no TradeZella copy, non-negotiables 5–6; proposed at Checkpoint A);
 * keys keep the feature-parity §10 names.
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
  "exceeded-average-hold": meta("exceeded-average-hold", "trade", "Held longer than usual", "info", ["fills", "history"]),
  "held-loser-long": meta("held-loser-long", "trade", "Loss held longer than your winners", "warning", ["fills", "history"]),
  "loss-streak-short-gap": meta("loss-streak-short-gap", "trade", "Second loss soon after a loss", "warning"),
  "scale-in": meta("scale-in", "trade", "Added to the position", "info"),
  "scale-out": meta("scale-out", "trade", "Closed in parts", "info"),
  "unusual-volume": meta("unusual-volume", "trade", "Unusual size", "info", ["fills", "history"]),
  "peak-above-average-win": meta("peak-above-average-win", "trade", "Passed your average win, closed below it", "warning", ["mfe", "history"]),
  "maximise-profit": meta("maximise-profit", "trade", "Kept under half the move", "info", ["mfe"]),
  "no-drawdown": meta("no-drawdown", "trade", "Never went against you", "positive", ["mae"]),
  "drawdown-exceeds-profit": meta("drawdown-exceeds-profit", "trade", "Went against you more than it made", "warning", ["mae"]),
  "drawdown-vs-profit-positive": meta("drawdown-vs-profit-positive", "trade", "Small dip for the result", "positive", ["mae"]),
  "average-loss-exceeds-average-win": meta("average-loss-exceeds-average-win", "day", "Losses bigger than wins", "warning"),
  "deep-in-drawdown": meta("deep-in-drawdown", "day", "Near your daily stop", "warning", ["fills", "daily-stop"]),
  "flip-flop-red": meta("flip-flop-red", "day", "Result swung, ended down", "warning"),
  "flip-flop-green": meta("flip-flop-green", "day", "Result swung, ended up", "info"),
  "gave-back-peak": meta("gave-back-peak", "day", "Gave back much of the day's peak", "warning"),
  "high-conviction": meta("high-conviction", "day", "Larger size than usual", "info", ["fills", "history"]),
  overconfidence: meta("overconfidence", "day", "Sized up after a win", "warning"),
  overtrading: meta("overtrading", "day", "Many more trades than usual", "warning", ["fills", "history"]),
  "unusual-trade-count": meta("unusual-trade-count", "day", "Unusual number of trades", "info", ["fills", "history"]),
  "patience-paid-off": meta("patience-paid-off", "day", "Held a winner to its planned R", "positive", ["fills", "history"]),
  "perfect-day": meta("perfect-day", "day", "Perfect day", "positive", ["progress"]),
  "revenge-cycle": meta("revenge-cycle", "day", "Larger trade soon after a loss", "warning"),
  "tilt-session": meta("tilt-session", "day", "Several losses close together", "warning"),
  "left-money-on-table": meta("left-money-on-table", "day", "Winners kept under half the move", "info", ["mfe"]),
  "low-efficiency": meta("low-efficiency", "day", "Winners kept under a third of the move", "warning", ["mfe"]),
};

/** The proposed thresholds (Checkpoint A, applied until Ikram decides). */
export const INSIGHT_THRESHOLDS = {
  /** History an average reads: closed trades in this many days before the trade's (or day's) day. */
  baselineDays: 60,
  /** Below this many history trades, comparisons with your average are skipped. */
  baselineMinTrades: 10,
  /** Held longer than usual: hold ≥ this × your average hold. */
  holdMultiple: 2,
  /** Loss held longer than your winners: a loss held ≥ this × your average winner's hold. */
  loserHoldMultiple: 1.5,
  /** Second loss soon after a loss: a loss opened within this many minutes of the previous loss closing. */
  lossGapMin: 15,
  /** Unusual size: lots ≥ high × or ≤ low × your average lots. */
  volumeHigh: 1.5,
  volumeLow: 0.5,
  /** Kept under half the move: a winner kept less than this share of its MFE (gross R ÷ MFE in R). */
  captureMin: 0.5,
  /** Small dip for the result: a winner whose MAE in R is at most this share of its net R. */
  maeShareOfProfit: 0.5,
  /** Near your daily stop: the day's worst realised dip reached this share of your daily stop. */
  deepDrawdownShare: 0.75,
  /** Flip-flop: the day's realised result (after each exit) changed sign at least this many times. */
  flipFlopCrossings: 2,
  /** Gave back much of the day's peak: a realised peak of at least this many R, then at least this share given back. */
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
  /** Winners kept under half the move: the day's winners kept less than this share of their MFE… */
  dayCaptureMin: 0.5,
  /** …low efficiency below this share (replaces Winners kept under half the move). */
  dayCaptureLow: 0.33,
} as const;

export type InsightThresholds = { readonly [K in keyof typeof INSIGHT_THRESHOLDS]: number };
