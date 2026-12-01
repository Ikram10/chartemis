import { insightsOfTrade, type Insight } from "@chartemis/core";
import type { LegRow } from "@/lib/analytics/fills";
import { buildInsights, insightsByDay } from "@/lib/insights/build";
import { STARTING_BALANCE } from "./fixtures";
import { PROGRESS_DAYS } from "./progress-data";
import { labTradeOf } from "./reports-data";
import { TRADE_PAGES } from "./trade-page-data";
import { TRADE_ROWS, ukAt } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";

/**
 * The fixture month through the live insights path (5E-ii, `lib/insights/build.ts`): each trade's
 * executions as stored legs, the balance before each day from the fixture balances, Progress's
 * perfect days. A test checks it gives the approved lab insights (`insights-data.ts`).
 */

const TRADES = TRADE_ROWS.map(labTradeOf);

const LEGS = new Map<string, LegRow[]>(
  TRADE_ROWS.map((row) => {
    const day = row.fixture.openedAt.slice(0, 10);
    return [
      row.slug,
      row.page.executions.map((e, i) => ({ side: e.side === "Buy" ? "buy" : "sell", at: ukAt(`${day}T${e.time.slice(0, 5)}`).toISOString(), price: e.price, lots: e.lots, sort: i })),
    ];
  }),
);

/** The account balance just before an instant: the balance after the last trade closed by then. */
const balanceBefore = (at: Date) => {
  let balance = STARTING_BALANCE;
  for (const t of TRADES) if (t.closedAt < at) balance = t.row.fixture.balanceAfter;
  return balance;
};

export const LAB_LIVE_INSIGHTS: readonly Insight[] = buildInsights({
  history: TRADES,
  trades: TRADES,
  legs: LEGS,
  dailyStopPct: LAB_SETTINGS.risk.dailyStopPct,
  balanceBefore,
  perfectDays: new Set(PROGRESS_DAYS.filter((d) => d.score.perfect === true).map((d) => d.date)),
});

/** The twin's day cards: insights by close day. */
export const LAB_LIVE_INSIGHTS_BY_DAY = insightsByDay(LAB_LIVE_INSIGHTS);

/** The twin trade page's insights: its id is a lab UUID numbered by its place in `TRADE_PAGES` (app-shell-trade.ts). */
export function labLiveInsightsOfTrade(id: string): Insight[] {
  const slug = TRADE_PAGES[Number(id.slice(-12)) - 1]?.slug;
  const t = TRADES.find((x) => x.id === slug);
  return t ? insightsOfTrade(LAB_LIVE_INSIGHTS, t) : [];
}
