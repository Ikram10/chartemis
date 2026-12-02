import { INSIGHT_THRESHOLDS, INSIGHTS, type Insight, type InsightKey } from "@chartemis/core";
import { formatPercent, formatR, roundTo } from "@/lib/format";

/**
 * One plain sentence per insight (Phase 5E), from the numbers core gives it. Privacy hides size and
 * % of balance (Q49): lots and the day's dip as a % are left out of the sentence; R stays.
 */

const MINUS = "−";
const num = (n: number, digits = 1) => {
  const v = roundTo(n, digits);
  return `${v < 0 ? MINUS : ""}${Math.abs(v).toFixed(digits)}`;
};
const times = (n: number) => `${num(n, 1)}×`;
/** "45 min", "2h 10m". */
export function duration(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${rest}m` : `${h}h`;
}
const share = (x: number) => formatPercent(x * 100);
const lots = (n: number) => `${roundTo(n, 2).toFixed(2)} lots`;
const DAYS = INSIGHT_THRESHOLDS.baselineDays;

export const insightLabel = (key: InsightKey) => INSIGHTS[key].label;

export function insightSentence(i: Pick<Insight, "key" | "facts">, opts: { readonly privacy?: boolean } = {}): string {
  const f = i.facts;
  const p = opts.privacy === true;
  switch (i.key) {
    case "exceeded-average-hold":
      return `Held ${duration(f.holdMin!)}, ${times(f.multiple!)} your ${DAYS}-day average of ${duration(f.averageMin!)}.`;
    case "held-loser-long":
      return `A loss held ${duration(f.holdMin!)}, ${times(f.multiple!)} your average winner's ${duration(f.averageWinnerMin!)}.`;
    case "loss-streak-short-gap":
      return `Opened ${duration(f.gapMin!)} after the previous loss closed.`;
    case "scale-in":
      return `Entered in ${f.entries} fills.`;
    case "scale-out":
      return `Closed in ${f.exits} fills.`;
    case "unusual-volume":
      return p ? `Sized ${times(f.multiple!)} your ${DAYS}-day average.` : `${lots(f.lots!)}, ${times(f.multiple!)} your ${DAYS}-day average of ${lots(f.averageLots!)}.`;
    case "peak-above-average-win":
      return `Reached ${formatR(f.mfeR!)}, above your average win of ${formatR(f.averageWinR!)}, and closed at ${formatR(f.r!)} (all gross, before costs).`;
    case "maximise-profit":
      return `Kept ${share(f.captured!)} of the move it reached (${formatR(f.grossR!)} gross of ${formatR(f.mfeR!)}).`;
    case "no-drawdown":
      return "Never went against you after entry.";
    case "drawdown-exceeds-profit":
      return `Went ${formatR(f.maeR!).replace("+", "")} against you for a ${formatR(f.r!)} result.`;
    case "drawdown-vs-profit-positive":
      return `Only ${formatR(f.maeR!).replace("+", "")} against you for a ${formatR(f.r!)} result.`;
    case "average-loss-exceeds-average-win":
      return `Average loss ${formatR(-f.averageLossR!)} against an average win of ${formatR(f.averageWinR!)}.`;
    case "deep-in-drawdown":
      return p
        ? `The day's worst point reached ${share(f.share!)} of your daily stop.`
        : `Down ${num(f.worstPct!, 2)}% at the day's worst, ${share(f.share!)} of your ${num(f.dailyStopPct!, 1)}% daily stop.`;
    case "flip-flop-red":
      return `The day's result changed sign ${f.crossings} times and ended red.`;
    case "flip-flop-green":
      return `The day's result changed sign ${f.crossings} times and ended green.`;
    case "gave-back-peak":
      return `Up ${formatR(f.peakR!)} at the best, closed at ${formatR(f.closeR!)}: ${share(f.givenBack!)} given back.`;
    case "high-conviction":
      return p ? `Average size ${times(f.multiple!)} your ${DAYS}-day average.` : `Average size ${lots(f.averageLots!)}, ${times(f.multiple!)} your ${DAYS}-day average.`;
    case "overconfidence":
      return `Sized up ${times(f.multiple!)} on the trade after a win.`;
    case "overtrading":
      return `${f.trades} trades, ${times(f.multiple!)} your ${DAYS}-day average of ${num(f.average!)} a day.`;
    case "unusual-trade-count":
      return `${f.trades} ${f.trades === 1 ? "trade" : "trades"} against your ${DAYS}-day average of ${num(f.average!)} a day.`;
    case "patience-paid-off":
      return `A winner held ${duration(f.holdMin!)} (your average winner: ${duration(f.averageWinnerMin!)}) and reached its planned ${num(f.plannedR!, 2)}R.`;
    case "perfect-day":
      return "Every Progress rule met.";
    case "revenge-cycle":
      return `A larger trade opened within ${INSIGHT_THRESHOLDS.revengeGapMin} min of a loss.`;
    case "tilt-session":
      return `${f.losses} losses within ${duration(f.spanMin!)}.`;
    case "left-money-on-table":
    case "low-efficiency":
      return `Your winners kept ${share(f.captured!)} of the move they reached (${f.trades} with MFE recorded).`;
  }
}

const T = INSIGHT_THRESHOLDS;
const pctOf = (x: number) => `${Math.round(x * 100)}%`;

/** When each insight fires, in words, from the thresholds (the Checkpoint A table and the tooltips). */
export const INSIGHT_RULES: Readonly<Record<InsightKey, string>> = {
  "exceeded-average-hold": `Held ${T.holdMultiple}× your average hold or longer.`,
  "held-loser-long": `A loss held ${T.loserHoldMultiple}× your average winner's hold or longer.`,
  "loss-streak-short-gap": `A loss opened within ${T.lossGapMin} min of the previous loss closing.`,
  "scale-in": "More than one entry fill.",
  "scale-out": "More than one exit fill.",
  "unusual-volume": `Lots at ${T.volumeHigh}× or more, or ${T.volumeLow}× or less, of your average.`,
  "peak-above-average-win": "Typed MFE above your average win, while the trade closed below it (gross R, before costs).",
  "maximise-profit": `A winner kept less than ${pctOf(T.captureMin)} of its typed MFE (gross R).`,
  "no-drawdown": "Typed MAE at the entry price: it never went against you.",
  "drawdown-exceeds-profit": "A winner whose typed MAE (in R) was larger than its net result.",
  "drawdown-vs-profit-positive": `A winner whose typed MAE was at most ${pctOf(T.maeShareOfProfit)} of its net result.`,
  "average-loss-exceeds-average-win": "Wins and losses on the day, and the average loss was bigger than the average win (R).",
  "deep-in-drawdown": `The day's worst realised point reached ${pctOf(T.deepDrawdownShare)} of your daily stop.`,
  "flip-flop-red": `The day's result (after each exit) changed sign ${T.flipFlopCrossings} times or more and the day ended a loss (beyond your breakeven band).`,
  "flip-flop-green": `The day's result (after each exit) changed sign ${T.flipFlopCrossings} times or more and the day ended a win (beyond your breakeven band).`,
  "gave-back-peak": `The day reached ${T.peakMinR}R or more and closed having given back ${pctOf(T.giveBackShare)} or more of it.`,
  "high-conviction": `The day's average lots at ${T.convictionMultiple}× your average or more.`,
  overconfidence: `The next trade after a win, the same day, sized up by ${pctOf(T.sizeUpAfterWin - 1)} or more.`,
  overtrading: `Trades on the day at ${T.overtradingMultiple}× your average per trading day or more.`,
  "unusual-trade-count": `Trades at your average + ${T.unusualSd} standard deviations or more, or one trade when you average ${T.unusualLowAverage} or more.`,
  "patience-paid-off": "A winner held as long as your average winner or longer that reached its planned R (gross).",
  "perfect-day": "Every Progress rule met (Progress Tracker's perfect day).",
  "revenge-cycle": `A larger trade opened within ${T.revengeGapMin} min of a loss closing.`,
  "tilt-session": `${T.tiltLosses} losses closed within ${T.tiltWindowMin} min.`,
  "left-money-on-table": `The day's winners with a typed MFE kept less than ${pctOf(T.dayCaptureMin)} of it.`,
  "low-efficiency": `The day's winners with a typed MFE kept less than ${pctOf(T.dayCaptureLow)} of it.`,
};

/** "Your average" reads your closed live trades in the days before, never the filtered view. */
export const BASELINE_NOTE = `"Your average" is over your closed trades in the ${T.baselineDays} days before the trade's day (not the day itself, and whatever the filters), and needs ${T.baselineMinTrades} of them; with fewer, those insights wait.`;
