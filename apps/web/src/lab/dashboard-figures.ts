/**
 * The Dashboard figures on the fixture month (Phase 5B): the same `dashboardFigures` the live page
 * runs, on the fixture trades (core analytics shape) and their fixture grades. Nothing is read.
 */
import { filterTrades, isEmptyFilter } from "@chartemis/core";
import { dateRangeFromParams, filterFromParams, tagIndexOf, type ParamsInput } from "@/lib/analytics/filter-params";
import { dashboardFigures, type DashboardFigures } from "@/lib/dashboard/figures";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY } from "./filter-data";
import { STARTING_BALANCE } from "./fixtures";
import { gradedTrades } from "./next-models-data";
import { labTradeOf, realisedTradeOf } from "./reports-data";
import { FIXTURE_TODAY, JOURNALED_NO_TRADE_DAYS } from "./system-data";
import { TRADE_ROWS } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";

const LAB_TRADES = TRADE_ROWS.map(labTradeOf).sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
/** Every graded fixture trade, by its day slug's trade id. */
export const LAB_GRADED = [...gradedTrades("slq"), ...gradedTrades("smc"), ...gradedTrades("smc-2-0")];
const gradeOf = new Map(LAB_GRADED.map((g) => [g.trade.openedAt, g]));

function figuresFor(trades: typeof LAB_TRADES): DashboardFigures {
  return dashboardFigures({
    trades,
    graded: trades.flatMap((t) => {
      const g = gradeOf.get(t.row.fixture.openedAt);
      return g ? [g] : [];
    }),
    startBalance: STARTING_BALANCE,
    // The fixture's own balance before the first trade shown (the ledger's role on the live page).
    openingBalance: trades.length ? trades[0]!.row.fixture.balanceAfter - trades[0]!.row.fixture.net : STARTING_BALANCE,
    fills: new Map(trades.map((t) => [t.id, realisedTradeOf(t.row)])),
    breakevenR: 0.1,
    timeZone: LAB_SETTINGS.timeZone,
  });
}

/** Journaled days (system-data's rule: every day before today with a trade, plus 4 and 10 Nov). */
export const LAB_JOURNALED: ReadonlySet<string> = new Set(
  [...new Set([...LAB_TRADES.map((t) => Number(t.day.slice(8, 10))), ...JOURNALED_NO_TRADE_DAYS])]
    .filter((d) => d < FIXTURE_TODAY)
    .map((d) => `2026-11-${String(d).padStart(2, "0")}`),
);

/** The whole fixture month. */
export const LAB_DASHBOARD = figuresFor(LAB_TRADES);

/** The fixture month narrowed by the URL's filters and date range, as the live page does. */
export function labDashboardFor(params: ParamsInput): { figures: DashboardFigures | null; narrowed: boolean } {
  const range = dateRangeFromParams(params, LAB_FILTER_TODAY);
  const base = filterFromParams(params, tagIndexOf(LAB_FILTER_SOURCES), { rulesMissed: true });
  const trades = filterTrades(LAB_TRADES, { ...base, from: range.from, to: range.to });
  return { figures: trades.length ? figuresFor(trades) : null, narrowed: !isEmptyFilter(base) || range.preset !== "all" };
}
