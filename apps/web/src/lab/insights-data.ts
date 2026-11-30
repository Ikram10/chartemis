import { excursionInR, insightsFor, insightsOfTrade, type Insight, type InsightKey, type InsightTrade } from "@chartemis/core";
import { PROGRESS_DAYS } from "./progress-data";
import { labTradeOf, type LabTrade } from "./reports-data";
import { TRADE_ROWS, ukAt, type TradeRow } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";

/**
 * Insights lab data (Phase 5E): the fixture month through core `insightsFor`, as the live pages will
 * run your trades. The month is the history too, so the comparisons with your average start only
 * once 10 trades are behind a day (INSIGHT_THRESHOLDS.baselineMinTrades).
 */

export type LabInsightTrade = InsightTrade & LabTrade;

export function insightTradeOf(row: TradeRow): LabInsightTrade {
  const t = labTradeOf(row);
  const day = row.fixture.openedAt.slice(0, 10);
  const fills = row.page.executions.map((e) => ({
    at: ukAt(`${day}T${e.time.slice(0, 5)}`),
    side: e.gross === null ? ("entry" as const) : ("exit" as const),
    lots: e.lots,
    gross: e.gross,
  }));
  const ex = row.page.excursion;
  const excursionR =
    ex && row.page.stopField !== null
      ? excursionInR({ direction: row.page.direction === "Long" ? "long" : "short", entry: row.page.entry, stop: row.page.stopField, mae: ex.mae, mfe: ex.mfe })
      : null;
  return { ...t, fills, excursionR };
}

export const LAB_INSIGHT_TRADES: readonly LabInsightTrade[] = TRADE_ROWS.map(insightTradeOf);

/** Balance before each day's first trade. */
const DAY_START = new Map(
  TRADE_ROWS.map((r) => [r.fixture.openedAt.slice(0, 10), r.fixture.balanceAfter - r.fixture.net] as const).reverse(),
);

const PERFECT = new Set(PROGRESS_DAYS.filter((d) => d.score.perfect === true).map((d) => d.date));

export const LAB_INSIGHTS: readonly Insight[] = insightsFor(LAB_INSIGHT_TRADES, {
  history: LAB_INSIGHT_TRADES,
  dailyStopPct: LAB_SETTINGS.risk.dailyStopPct,
  dayStartBalance: DAY_START,
  perfectDays: PERFECT,
});

/** A fixture day's insights, by day of November: the day's own, then its trades'. */
export const labInsightsOfDay = (dayOfMonth: number): Insight[] => {
  const key = `2026-11-${String(dayOfMonth).padStart(2, "0")}`;
  const all = LAB_INSIGHTS.filter((i) => i.day === key);
  return [...all.filter((i) => i.level === "day"), ...all.filter((i) => i.level === "trade")];
};

/** A fixture trade's own insights and its day's, by trade slug; none for a trade outside the month (12 Oct). */
export function labInsightsOfTrade(slug: string): Insight[] {
  const t = LAB_INSIGHT_TRADES.find((x) => x.id === slug);
  return t ? insightsOfTrade(LAB_INSIGHTS, t) : [];
}

/** Sample numbers for each insight's sentence on the catalogue page (labelled as samples there). */
export const SAMPLE_FACTS: Readonly<Record<InsightKey, Readonly<Record<string, number>>>> = {
  "exceeded-average-hold": { holdMin: 130, averageMin: 52, multiple: 2.5 },
  "held-loser-long": { holdMin: 95, averageWinnerMin: 58, multiple: 1.64 },
  "loss-streak-short-gap": { gapMin: 9 },
  "scale-in": { entries: 2 },
  "scale-out": { exits: 2 },
  "unusual-volume": { lots: 9.2, averageLots: 5.6, multiple: 1.64 },
  "peak-above-average-win": { mfeR: 2.6, averageWinR: 2.1, r: 0.95 },
  "maximise-profit": { grossR: 1.1, mfeR: 3.2, captured: 0.34 },
  "no-drawdown": {},
  "drawdown-exceeds-profit": { maeR: 0.9, r: 0.6 },
  "drawdown-vs-profit-positive": { maeR: 0.3, r: 1.95 },
  "average-loss-exceeds-average-win": { averageWinR: 0.9, averageLossR: 1.05 },
  "deep-in-drawdown": { worstPct: -1.6, dailyStopPct: -2, share: 0.8 },
  "flip-flop-red": { crossings: 3 },
  "flip-flop-green": { crossings: 2 },
  "gave-back-peak": { peakR: 1.9, closeR: 0.4, givenBack: 0.79 },
  "high-conviction": { averageLots: 8.4, baselineLots: 5.6, multiple: 1.5 },
  overconfidence: { lots: 7.5, previousLots: 5.6, multiple: 1.34 },
  overtrading: { trades: 4, average: 1.2, multiple: 3.33 },
  "unusual-trade-count": { trades: 1, average: 3.4 },
  "patience-paid-off": { holdMin: 154, averageWinnerMin: 102, plannedR: 5 },
  "perfect-day": {},
  "revenge-cycle": { lots: 7.5 },
  "tilt-session": { losses: 3, spanMin: 41 },
  "left-money-on-table": { captured: 0.42, trades: 2 },
  "low-efficiency": { captured: 0.28, trades: 1 },
};
