import { USERS } from "./fixtures";
import { isoDay, lastWeekday, tradeId } from "./seed";

/** Every signed-in page, opened by the everyday trader. */
export const trade = tradeId(USERS.trader, 20);
export const day = isoDay(lastWeekday());
export const PAGES = [
  "/", "/today", "/today/close", "/trades", "/trades?view=day", "/trades?view=week", "/trades/stops", `/trades/${trade}`, `/trades/${trade}/edit`, "/grade", "/notebook", `/notebook/day/${day}`, "/notebook/templates",
  "/progress", "/progress/edit", "/review", "/reports/performance", "/reports/overview", "/reports/day-time", "/reports/symbols", "/reports/risk", "/reports/grades", "/reports/models", "/reports/tags", "/reports/wins-losses", "/reports/psychology",
  "/reports/compare", "/reports/calendar", "/reports/recaps", "/reports/what-if", "/reports/pivot", "/reports/custom-stats", "/models", "/models/slq", "/models/slq/rules", "/models/slq/trades", "/backtest", "/backtest/new", "/backtest/compare",
  "/import", "/add-trade", "/settings/accounts", "/settings/accounts/add", "/settings/risk", "/settings/sessions", "/settings/news", "/settings/instruments", "/settings/tags", "/settings/import-history", "/settings/backup",
];

