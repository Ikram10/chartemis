import type { ParamsInput } from "@/lib/analytics/filter-params";
import { customStatsView, pivotView, whatIfView } from "@/lib/reports/tools";
import { labTradeOf, TAG_CATEGORIES } from "./reports-data";
import { slugOf } from "./trade-page-data";
import { TRADE_ROWS } from "./trades-data";

/**
 * The tools (Phase 5F) on the fixture month: the same builders the live pages run. The fixtures hold
 * no typed MFE, so What-If's target raises nothing; the models are the fixture's three.
 */
const TRADES = TRADE_ROWS.map(labTradeOf);
const MODELS = [...new Set(TRADES.map((t) => t.model).filter((m): m is string => m !== null))].map((m) => ({ id: m, name: m }));
const BAND = 0.1;

export const labWhatIf = (params: ParamsInput) => whatIfView(TRADES, params, { models: MODELS, breakevenR: BAND });
export const labPivot = (params: ParamsInput) =>
  pivotView(TRADES, params, { categories: TAG_CATEGORIES.filter((c) => c.id !== "model"), modelName: (id) => id ?? "No model", breakevenR: BAND });
export const labCustomStats = (params: ParamsInput) => customStatsView(TRADES, params, BAND);
/** A fixture trade's page, by its row slug. */
export const labTradeHref = (id: string) => `/lab/trade/${slugOf(TRADES.find((t) => t.id === id)?.row.fixture.day ?? "")}`;
