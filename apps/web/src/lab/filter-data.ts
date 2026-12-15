/**
 * The live Filters and Date range on the fixture month (Phase 5A): the same URL params, spec and core
 * predicate (`filterTrades`) as the real pages, with the fixture tag categories in place of a saved
 * library. Nothing is read or saved.
 */
import { filterTrades, isEmptyFilter } from "@chartemis/core";
import { dateRangeFromParams, filterFromParams, tagIndexOf, type FilterSources, type ParamsInput } from "@/lib/analytics/filter-params";
import { kpiFigures } from "@/lib/trades/kpis";
import { FIXTURE_TAG_CATEGORIES } from "./fixture-tags";
import { labTradeOf } from "./reports-data";
import { FTMO_ACCOUNT } from "./settings-data";
import { TRADE_ROWS } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";
import { gradedTrades, TEMPLATE_OF_FIXTURE } from "./next-models-data";

/** The lab's today (Thu 19 Nov 2026). */
export const LAB_FILTER_TODAY = "2026-11-19";

const LAB_TRADES = TRADE_ROWS.map(labTradeOf);

export const LAB_FILTER_SOURCES: FilterSources = {
  symbols: [...new Set(LAB_TRADES.map((t) => t.symbol))].sort(),
  // The fixture trades name their model, so the name is the id here.
  models: [...new Set(LAB_TRADES.map((t) => t.model!))].map((name) => ({ id: name, name })),
  tagCategories: FIXTURE_TAG_CATEGORIES.filter((c) => !c.derived).map((c) => ({ id: c.id, label: c.label, tags: c.tags.map((t) => ({ id: `${c.id}:${t.value}`, value: t.value })) })),
  sessions: LAB_SETTINGS.sessions.map((s) => s.label),
  windows: LAB_SETTINGS.executionWindows.map((w) => w.label),
  // N05: the rules your grades missed at least once, for "Rule missed" (the evidence sheet's "Open in Trades").
  rules: (Object.entries(TEMPLATE_OF_FIXTURE) as [string, (typeof TEMPLATE_OF_FIXTURE)[keyof typeof TEMPLATE_OF_FIXTURE]][]).flatMap(([name, key]) => {
    const seen = new Map<string, string>();
    for (const g of gradedTrades(key)) for (const grp of g.snapshot.groups) for (const r of grp.rules) if (r.result === "missed") seen.set(r.id, `${name} · ${r.text}`);
    return [...seen].map(([id, label]) => ({ id, label }));
  }),
};

/** The KPI row on the fixture trades the URL selects; null when none match. */
export function labKpisFor(params: ParamsInput) {
  const range = dateRangeFromParams(params, LAB_FILTER_TODAY);
  const base = filterFromParams(params, tagIndexOf(LAB_FILTER_SOURCES), { rulesMissed: true });
  const trades = filterTrades(LAB_TRADES, { ...base, from: range.from, to: range.to });
  const narrowed = !isEmptyFilter(base) || range.preset !== "all";
  if (!trades.length) return { kpis: null, trades: 0, narrowed, rangeLabel: range.label };
  return {
    trades: trades.length,
    narrowed,
    rangeLabel: range.label,
    kpis: kpiFigures([{ currency: FTMO_ACCOUNT.currency, breakevenR: FTMO_ACCOUNT.breakevenR, startBalance: FTMO_ACCOUNT.baseBalance, trades: trades.map((t) => ({ r: t.r, net: t.net, pips: t.pips, day: t.day })) }]),
  };
}
