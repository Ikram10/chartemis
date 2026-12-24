/**
 * The Reports figures on the fixture month (Phase 5C): the same `reportsFigures` and
 * `tagReportFigures` the live pages run, on the fixture trades in the core analytics shape and their
 * fills. Nothing is read.
 */
import { labRecapPack } from "./review-pack-data";
import { LAB_LIVE_INSIGHTS } from "./insights-live";
import { filterTrades, isEmptyFilter, modelTemplate } from "@chartemis/core";
import type { LiveReportsBody } from "@/components/reports/live-reports-view";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import { carriedQuery, dateRangeFromParams, filterFromParams, tagIndexOf, type ParamsInput } from "@/lib/analytics/filter-params";
import { liveBalances } from "@/lib/dashboard/live-figures";
import { reportsFigures, tagReportFigures, type ReportsFigures, type RepTagReport, type TagReportSpec } from "@/lib/reports/figures";
import { liveModelsReport, liveReportsFigures, liveTagReport } from "@/lib/reports/live-figures";
import { modelsReport, type ModelReportLine } from "@/lib/reports/models";
import { liveBuckets, liveCalendar, liveCompare, liveRecap, liveRecapList, monthTrades } from "@/lib/reports/live-5d";
import { monthFromParams } from "@/lib/dashboard/month-param";
import { buildFilterSpec } from "@/lib/analytics/filter-params";
import type { AnalyticsTrade, TagLibrary } from "@chartemis/core";
import type { GradedItem } from "@/lib/grading/figures";
import { LAB_JOURNALED } from "./dashboard-figures";
import { fixtureTagDescription } from "./fixture-tags";
import { STARTING_BALANCE } from "./fixtures";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY } from "./filter-data";
import { FTMO_ACCOUNT } from "./settings-data";
import { gradedTrades, TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { dayStats, labTradeOf, realisedTradeOf, TAG_CATEGORIES } from "./reports-data";
import { MODEL_ID, slugOf } from "./trade-page-data";
import { customStatsView, pivotView, whatIfView } from "@/lib/reports/tools";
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
export type LabLiveReportsTab = "performance" | "overview" | "models" | "tags" | "day-time" | "symbols" | "grades" | "risk" | "wins-losses" | "psychology" | "what-if" | "pivot" | "custom-stats" | "compare" | "calendar" | "recaps";

/** The fixture categories as the live page reads its library: only Mistakes and Setups are looked up by kind. */
const LAB_LIBRARY = [
  { id: "mistakes", label: "Mistakes", kind: "mistakes", archived: false, pickOne: false, required: false, models: [], noModel: true, tags: [] },
  { id: "setups", label: "Setups", kind: "setups", archived: false, pickOne: false, required: false, models: [], noModel: true, tags: [] },
] as unknown as TagLibrary;

export function labLiveReports(params: ParamsInput, tab: LabLiveReportsTab, category?: string) {
  const range = dateRangeFromParams(params, LAB_FILTER_TODAY);
  const base = filterFromParams(params, tagIndexOf(LAB_FILTER_SOURCES));
  const keyed = (list: typeof LAB_TRADES): LiveTrade[] => list.map((t) => ({ ...t, accountId: FTMO_ACCOUNT.id, model: t.model ? TEMPLATE_OF_FIXTURE[t.model as keyof typeof TEMPLATE_OF_FIXTURE] : null }));
  // Compare and Recaps take every trade; Calendar the filters over its own month; the rest the filters and range,
  // filtered on the fixture's model names (the lab's filter ids), then keyed by template, as the grades are.
  const ownSet = tab === "compare" || tab === "recaps";
  const month = tab === "calendar" ? monthFromParams(params, LAB_FILTER_TODAY) : null;
  const unranged = keyed(filterTrades(LAB_TRADES, base));
  const trades: LiveTrade[] = ownSet ? keyed(LAB_TRADES) : month ? monthTrades(unranged, month) : keyed(filterTrades(LAB_TRADES, { ...base, from: range.from, to: range.to }));
  const filtered = !isEmptyFilter(base);
  const narrowed = ownSet ? false : month ? filtered : filtered || range.preset !== "all";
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
  const modelNames = new Map(LAB_MODELS.map((m) => [m.id, m.name]));
  const riskChecks = new Map(
    LAB_GRADED_BY_TRADE.map(([id, g]) => [id, { riskPct: g.snapshot.riskPct ?? null, capPct: g.snapshot.riskCapPct ?? null, score: { passed: g.snapshot.score.passed, total: g.snapshot.score.total }, passMark: g.snapshot.model.passMark }]),
  );
  const recapInput = {
    today: LAB_FILTER_TODAY,
    viewed: new Set<string>(["weekly-2026-11-02"]),
    accountLabel: FTMO_ACCOUNT.name,
    library: LAB_LIBRARY,
    modelNames,
    grades: dataset.grades,
    riskChecks,
    breakevenR: balances.breakevenR,
    hrefBase: "/lab/app-shell/reports/recaps/",
    tradeHrefBase: "/lab/app-shell/trade/",
  };
  if (tab === "compare") {
    const spec = buildFilterSpec(LAB_FILTER_SOURCES);
    // The lab filters on the fixture's model names, so Compare runs on the unkeyed trades.
    const body: LiveReportsBody = { tab, spec, ...liveCompare(keyed(LAB_TRADES).map((t, i) => ({ ...t, model: LAB_TRADES[i]!.model })), params, { spec, tagIndex: tagIndexOf(LAB_FILTER_SOURCES), today: LAB_FILTER_TODAY, breakevenR: balances.breakevenR }) };
    return { trades: trades.length, scope, value, body } as const;
  }
  if (tab === "calendar") {
    const body: LiveReportsBody = {
      tab,
      view: liveCalendar(unranged.filter((t) => t.day.startsWith(`${month!.year}-`)), { month: month!, today: LAB_FILTER_TODAY, breakevenR: balances.breakevenR, journaled: LAB_JOURNALED, pathname: "/lab/app-shell/reports/calendar", params }),
      statsLabel: `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][month!.month - 1]} ${month!.year}`,
    };
    return { trades: trades.length, scope, value, body } as const;
  }
  if (tab === "recaps") {
    if (category) {
      const recap = liveRecap(trades, category, { ...recapInput, backHref: "/lab/app-shell/reports/recaps", insights: LAB_LIVE_INSIGHTS });
      return { trades: trades.length, scope, value, body: recap ? ({ tab: "recap", recap, markViewed: false, pack: labRecapPack(recap.id) } as LiveReportsBody) : null } as const;
    }
    return { trades: trades.length, scope, value, body: { tab, recaps: liveRecapList(trades, recapInput) } as LiveReportsBody } as const;
  }
  if (tab === "what-if" || tab === "pivot" || tab === "custom-stats") {
    // The tools (5F-ii) through the live builders; the fixture's exits stand in for the stored legs' prices.
    const rowOf = (t: LiveTrade) => (t as LiveTrade & { row: (typeof LAB_TRADES)[number]["row"] }).row;
    const exitR = (t: LiveTrade) => {
      const f = rowOf(t).fixture;
      const sign = f.direction === "Long" ? 1 : -1;
      const distance = Math.abs(f.entry - f.stop);
      return Math.max(...f.exits.map((e) => (sign * (e.price - f.entry)) / distance));
    };
    const body: LiveReportsBody =
      tab === "what-if"
        ? { tab, view: whatIfView(trades, params, { models: LAB_MODELS.map((m) => ({ id: m.id, name: m.name })), breakevenR: balances.breakevenR, exitR }) }
        : tab === "pivot"
          ? { tab, view: pivotView(trades, params, { categories: LAB_FILTER_SOURCES.tagCategories.map((c) => ({ id: c.id, label: c.label })), modelName: (id) => (id ? (new Map<string, string>(modelNames).get(id) ?? "Deleted model") : "No model"), breakevenR: balances.breakevenR }) }
          : { tab, view: customStatsView(trades, params, balances.breakevenR, (t) => `/lab/app-shell/trade/${slugOf(rowOf(t).fixture.day)}`) };
    return { trades: trades.length, scope, value, body } as const;
  }
  if (tab === "day-time" || tab === "symbols" || tab === "grades" || tab === "risk" || tab === "wins-losses" || tab === "psychology") {
    const body: LiveReportsBody = {
      ...liveBuckets(tab, trades, {
        breakevenR: balances.breakevenR,
        riskChecks,
        emotions: new Map(),
        library: LAB_LIBRARY,
        modelNames,
        ...(figures.dailyDrawdown ? { dayDips: figures.dailyDrawdown.list } : {}),
        dailyStopPct: LAB_SETTINGS.risk.dailyStopPct,
        dayScores: new Map(),
      }),
      closeHref: "/lab/start-my-day/review",
    };
    return { trades: trades.length, scope, value, body } as const;
  }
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

/* ------------------------------------------------------------ Evidence (N05) ------------------------------------------------------------ */

/** The fixture trades the evidence reads (the live Reports twin's: header filters, then the date range) and their grades. */
export const LAB_EVIDENCE_GRADES: ReadonlyMap<string, GradedItem> = new Map(LAB_GRADED_BY_TRADE);

export function labEvidenceTrades(params: ParamsInput): readonly AnalyticsTrade[] {
  const range = dateRangeFromParams(params, LAB_FILTER_TODAY);
  const base = filterFromParams(params, tagIndexOf(LAB_FILTER_SOURCES));
  return filterTrades(LAB_TRADES, { ...base, from: range.from, to: range.to });
}
