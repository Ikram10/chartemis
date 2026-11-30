/**
 * The Reports figures on the fixture month (Phase 5C): the same `reportsFigures` and
 * `tagReportFigures` the live pages run, on the fixture trades in the core analytics shape and their
 * fills. Nothing is read.
 */
import { filterTrades, isEmptyFilter, modelTemplate } from "@chartemis/core";
import type { LiveReportsBody } from "@/components/reports/live-reports-view";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import { carriedQuery, dateRangeFromParams, filterFromParams, tagIndexOf, type ParamsInput } from "@/lib/analytics/filter-params";
import { liveBalances } from "@/lib/dashboard/live-figures";
import { reportsFigures, tagReportFigures, type ReportsFigures, type RepTagReport, type TagReportSpec } from "@/lib/reports/figures";
import { liveModelsReport, liveReportsFigures, liveTagReport } from "@/lib/reports/live-figures";
import { modelsReport, type ModelReportLine } from "@/lib/reports/models";
import { fixtureTagDescription } from "./fixture-tags";
import { STARTING_BALANCE } from "./fixtures";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY } from "./filter-data";
import { FTMO_ACCOUNT } from "./settings-data";
import { gradedTrades, TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { dayStats, labTradeOf, realisedTradeOf, TAG_CATEGORIES } from "./reports-data";
import { MODEL_ID } from "./trade-page-data";
import { TRADE_ROWS } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";

const LAB_TRADES = TRADE_ROWS.map(labTradeOf).sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
/** The fixture's own balance before each trade (the ledger's role on the live page). */
const balanceBefore = new Map(LAB_TRADES.map((t) => [t.closedAt.getTime(), t.row.fixture.balanceAfter - t.row.fixture.net]));

export const LAB_REPORTS: ReportsFigures = reportsFigures({
  trades: LAB_TRADES,
  fills: new Map(LAB_TRADES.map((t) => [t.id, realisedTradeOf(t.row)])),
  openingBalance: STARTING_BALANCE,
  dayStartBalance: (firstClose) => balanceBefore.get(firstClose.getTime()) ?? null,
  dailyStopPct: LAB_SETTINGS.risk.dailyStopPct,
  loggedDays: dayStats().loggedDays,
  breakevenR: 0.1,
});

/** The base for % on the lab (the FTMO account's starting balance). */
export const LAB_START_BALANCE = STARTING_BALANCE;

const MODEL_NAME = new Map(Object.entries(MODEL_ID).map(([name, id]) => [id, name]));

/** A tag report on the fixture month; undefined for an unknown category. */
export function labTagReport(categoryId: string): RepTagReport | undefined {
  const category = TAG_CATEGORIES.find((c) => c.id === categoryId);
  if (!category) return undefined;
  return tagReportFigures(
    LAB_TRADES,
    { id: category.id, label: category.label, mistakes: category.id === "mistakes", labelOf: category.id === "model" ? (v) => MODEL_NAME.get(v) ?? v : undefined },
    0.1,
  );
}

/* ------------------------------------------------------------ Models report ------------------------------------------------------------ */


/** The Models report on the fixture month: each fixture model's trades and its graded snapshots. */
export const LAB_MODELS_REPORT: readonly ModelReportLine[] = modelsReport(
  (Object.keys(TEMPLATE_OF_FIXTURE) as (keyof typeof TEMPLATE_OF_FIXTURE)[]).map((name) => ({
    id: TEMPLATE_OF_FIXTURE[name],
    name,
    trades: LAB_TRADES.filter((t) => t.model === name),
    graded: gradedTrades(TEMPLATE_OF_FIXTURE[name]),
  })),
  0.1,
);

/** Every fixture tag's description, by `category:value`, for the tag report's chips. */
export const LAB_TAG_DESCRIPTIONS: Readonly<Record<string, string>> = Object.fromEntries(
  TAG_CATEGORIES.flatMap((c) =>
    [...new Set(LAB_TRADES.flatMap((t) => t.tags.filter((x) => x.category === c.id).map((x) => x.value)))].flatMap((v) => {
      const d = fixtureTagDescription(c.id, v);
      return d ? [[`${c.id}:${v}`, d] as const] : [];
    }),
  ),
);

/* ------------------------------------------------------------ Live twin (5C-ii) ------------------------------------------------------------ */

/**
 * The live Reports tabs on the fixture trades the URL's filters and date range select, through the
 * same live builders as `/reports` (`liveBalances`, `liveReportsFigures`, `liveTagReport`,
 * `liveModelsReport`). The fixture's own balances stand in for the ledger. Nothing is read.
 */
export function labLiveReports(params: ParamsInput, tab: "performance" | "overview" | "models" | "tags", category?: string) {
  const range = dateRangeFromParams(params, LAB_FILTER_TODAY);
  const base = filterFromParams(params, tagIndexOf(LAB_FILTER_SOURCES));
  // Filtered on the fixture's model names (the lab's filter ids), then keyed by template, as the grades are.
  const trades: LiveTrade[] = filterTrades(LAB_TRADES, { ...base, from: range.from, to: range.to }).map((t) => ({ ...t, accountId: FTMO_ACCOUNT.id, model: t.model ? TEMPLATE_OF_FIXTURE[t.model as keyof typeof TEMPLATE_OF_FIXTURE] : null }));
  const filtered = !isEmptyFilter(base);
  const narrowed = filtered || range.preset !== "all";
  const dataset = {
    accounts: [FTMO_ACCOUNT],
    grades: new Map(LAB_GRADED_BY_TRADE),
  } as unknown as Dataset;
  const ledger = new Map([[FTMO_ACCOUNT.id, { balanceBefore: (at: Date) => balanceBefore.get(at.getTime()) ?? STARTING_BALANCE }]]);
  const balances = liveBalances(dataset, trades, ledger, filtered);
  const scope = narrowed ? { trades: trades.length, rangeLabel: range.label } : null;
  if (!trades.length) return { trades: 0, scope, value: null, body: null } as const;
  const figures = liveReportsFigures(trades, balances, { fills: LAB_FILLS, filtered, dailyStopPct: LAB_SETTINGS.risk.dailyStopPct, loggedDays: dayStats().loggedDays });
  const value = { figures, startBalance: balances.startBalance, periodLabel: range.preset === "all" ? "All time" : range.label, tradeHrefBase: "/lab/app-shell/trade/", dayHrefBase: "/lab/app-shell/trades/day#day-", dayAnchor: "key" as const };
  const categories = LAB_LIVE_CATEGORIES;
  const body: LiveReportsBody | null =
    tab === "tags"
      ? (() => {
          const report = liveTagReport(trades, categories, category ?? "", balances.breakevenR);
          return report
            ? { tab, report, categories: categories.map(({ id, label }) => ({ id, label })), basePath: "/lab/app-shell/reports/tags/", descriptions: LAB_TAG_DESCRIPTIONS, query: carriedQuery(params) }
            : null;
        })()
      : tab === "models"
        ? { tab, models: liveModelsReport(dataset, trades, LAB_MODELS, balances.breakevenR) }
        : tab === "performance"
          ? { tab }
          : { tab: "overview" };
  return { trades: trades.length, scope, value, body } as const;
}

/** The live menu's categories on the fixture month: Model (by name), the fixture categories, window and session as fields. */
export const LAB_LIVE_CATEGORIES: readonly TagReportSpec[] = TAG_CATEGORIES.map((c): TagReportSpec =>
  c.id === "model"
    ? { id: "model", label: "Model", valuesOf: (t) => (t.model ? [t.model] : []), noneLabel: "No model", labelOf: (key) => LAB_MODELS.find((m) => m.id === key)?.name ?? key }
    : { id: c.id, label: c.label, ...(c.id === "mistakes" ? { mistakes: true } : {}) },
);

const LAB_FILLS = new Map(LAB_TRADES.map((t) => [t.id, realisedTradeOf(t.row)]));

/** The three templates as the live page reads models (names from the fixtures). */
const LAB_MODELS = (Object.keys(TEMPLATE_OF_FIXTURE) as (keyof typeof TEMPLATE_OF_FIXTURE)[]).map((name) => ({ ...modelTemplate(TEMPLATE_OF_FIXTURE[name]), id: TEMPLATE_OF_FIXTURE[name], name }));

/** Each graded fixture trade's snapshot, by the lab trade's id (the dataset's `grades`). */
const LAB_GRADED_BY_TRADE = (Object.values(TEMPLATE_OF_FIXTURE) as (typeof TEMPLATE_OF_FIXTURE)[keyof typeof TEMPLATE_OF_FIXTURE][]).flatMap((key) =>
  gradedTrades(key).flatMap((g) => {
    const t = LAB_TRADES.find((x) => x.row.fixture.openedAt === g.trade.openedAt);
    return t ? [[t.id, g] as const] : [];
  }),
);
