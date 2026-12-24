import { PanelSkeleton } from "@/components/states";
import "server-only";
import { ChartColumn } from "lucide-react";
import { StreamedContext } from "@/components/shell/page-title";
import { ReportsContext } from "@/components/shell/title-contexts";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { AccountControl, UnitControl, WithSteps } from "@/components/accounts/header-controls";
import { FiguresUnavailable } from "@/components/dashboard/app-dashboard";
import { FilterChips, FilterControls } from "@/components/filters/filter-bar";
import { NoMatches } from "@/components/filters/filter-scope";
import { LIVE_REPORTS_TABS, LiveReportsView, ReportsEmpty, type LiveReportsBody } from "@/components/reports/live-reports-view";
import { ExportPdfButton } from "@/components/reports/export-pdf";
import { ReportsLayout, ReportsNav, type ReportsTab } from "@/components/reports/reports-nav";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { MAX_TRADES } from "@/lib/analytics/dataset";
import { buildFilterSpec, carriedQuery, filterFromParams, type ParamsInput } from "@/lib/analytics/filter-params";
import { loadFills } from "@/lib/analytics/fills-read";
import { filterWithInsights, scopedTrades } from "@/lib/analytics/scope";
import { withInsightKeys } from "@/lib/insights/build";
import { parseRecapId } from "@/lib/reports/recaps";
import { addDays, daysInMonth, filterTrades } from "@chartemis/core";
import { COMPARE_GROUPS, compareGroupInput } from "@/lib/reports/compare";
import { customStatsView, pivotView, whatIfControls, whatIfView } from "@/lib/reports/tools";
import { loadToolPrices, MAX_PRICE_TRADES } from "@/lib/reports/tools-live";
import type { LiveTrade } from "@/lib/analytics/dataset";
import { loadInsights } from "@/lib/insights/live";
import { accountTradesFor } from "@/lib/dashboard/views";
import { liveBalances } from "@/lib/dashboard/live-figures";
import { loadLibrary } from "@/lib/models/data";
import { reportCategories, tagDescriptions } from "@/lib/reports/live-categories";
import { liveModelsReport, liveReportsFigures, liveTagReport } from "@/lib/reports/live-figures";
import { dayScores, journalDayCount, recapViews } from "@/lib/reports/live";
import { liveBuckets, liveCalendar, liveCompare, liveRecap, liveRecapList, monthTrades, type LiveBucketBody } from "@/lib/reports/live-5d";
import { journaledDays } from "@/lib/dashboard/live";
import { monthFromParams } from "@/lib/dashboard/month-param";
import { BUCKET_TABS, isToolTab, REPORTS_PAGE, type BucketTab } from "@/lib/reports/tabs";
import { reportsFigures } from "@/lib/reports/figures";
import { loadTradingSettings } from "@/lib/settings/data";
import { MovedStopsLine } from "@/components/trades/moved-stops-line";
import { EvidenceLinks } from "@/components/evidence/cost-button";
import { EvidenceSheet } from "@/components/evidence/evidence-sheet";
import { evidenceRefOf, liveEvidenceScope, liveEvidenceView, mistakeIdsOf, mistakesCategoryOf } from "@/lib/evidence/live";
import type { ModelReportLine } from "@/lib/reports/models";

export type LiveTab = ReportsTab;

export const reportsPath = (tab: LiveTab, category?: string) => (tab === "tags" ? `/reports/tags/${category}` : tab === "recaps" && category ? `/reports/recaps/${category}` : `/reports/${tab}`);

const isBucket = (tab: LiveTab): tab is BucketTab => BUCKET_TABS.some((b) => b.id === tab);
/** Compare and Recaps choose their own trades: the header's filters and date range don't apply there. */
const ownSet = (tab: LiveTab) => tab === "compare" || tab === "recaps";
const monthKeyOf = (m: { year: number; month: number }) => `${m.year}-${String(m.month).padStart(2, "0")}`;
const monthEndOf = (m: { year: number; month: number }) => new Date(Date.UTC(m.year, m.month, 0)).toISOString().slice(0, 10);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** The menu's tag reports, from your library and models. A failed read lists none (Models and rules stays). */
async function categoriesFor(pathname: string) {
  const library = await loadLibrary(pathname);
  return reportCategories(
    library.library,
    library.entries.map((e) => ({ id: e.model.id, name: e.model.name })),
  );
}

/**
 * The live Reports page (Phase 5C-ii, design-direction §2.8): the header with Filters, Date range,
 * accounts and the unit switch, the Reports tabs (Compare, Calendar and Recaps hidden until 5D), and
 * the tab's figures streaming in behind a placeholder. Every figure is on the trades the URL's
 * filters and date range select, on the selected accounts less backtest ones (Q125).
 */
export function LiveReportsPage({ tab, category, searchParams }: { tab: LiveTab; category?: string; searchParams: Promise<ParamsInput> }) {
  const pathname = reportsPath(tab, category);
  return (
    <AppShell active="reports" variant="app" collapseAtLg headerAccount={<AccountControl pathname={pathname} />}>
      <div className={REPORTS_PAGE}>
        <PageHeader
          title="Reports"
          icon={<ChartColumn />}
          context={
            ownSet(tab) || tab === "calendar" ? undefined : (
              <StreamedContext>
                <ReportsContext pathname={pathname} searchParams={searchParams} />
              </StreamedContext>
            )
          }
          dateRange=""
          soon={ownSet(tab)}
          period={tab === "compare" ? "Each group has its own dates" : tab === "recaps" ? "Each recap covers its own week or month" : undefined}
          controls={ownSet(tab) ? undefined : <FilterControls pathname={pathname} noRange={tab === "calendar"} />}
          chips={ownSet(tab) ? undefined : <FilterChips pathname={pathname} />}
          account={null}
          viewMode={<UnitControl pathname={pathname} withSteps />}
          tools={<ExportPdfButton />}
        />
        <ReportsLayout
          nav={
            <Suspense fallback={<ReportsNav tab={tab} category={category} basePath="/reports" categories={[]} tabs={LIVE_REPORTS_TABS} />}>
              <Nav tab={tab} category={category} pathname={pathname} searchParams={searchParams} />
            </Suspense>
          }
        >
          <Suspense fallback={<BodySkeleton tab={tab} />}>
            <WithSteps notice pathname={pathname}>
              <Body tab={tab} category={category} pathname={pathname} searchParams={searchParams} />
            </WithSteps>
          </Suspense>
        </ReportsLayout>
      </div>
    </AppShell>
  );
}


async function Nav({ tab, category, pathname, searchParams }: { tab: LiveTab; category?: string; pathname: string; searchParams: Promise<ParamsInput> }) {
  const query = carriedQuery(await searchParams);
  let categories: { id: string; label: string }[] = [];
  try {
    categories = (await categoriesFor(pathname)).map(({ id, label }) => ({ id, label }));
  } catch (e) {
    unstable_rethrow(e);
  }
  return <ReportsNav tab={tab} category={category} basePath="/reports" categories={categories} tabs={LIVE_REPORTS_TABS} query={query} />;
}

/** The whole page's placeholder, for a page that must read before it can draw its frame (a tag report checks its category). */
export function ReportsPageSkeleton({ tab }: { tab: LiveTab }) {
  return (
    <AppShell active="reports" variant="app" collapseAtLg>
      <div className="flex flex-col gap-6">
        <div aria-hidden className="h-16" />
        <BodySkeleton tab={tab} />
      </div>
    </AppShell>
  );
}

function BodySkeleton({ tab }: { tab: LiveTab }) {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <span className="sr-only">Loading your {tab === "models" ? "model figures" : tab === "tags" ? "tag report" : "report"}</span>
      <PanelSkeleton shape="line" className="h-24" />
      <div aria-hidden className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PanelSkeleton shape="chart" className="h-[320px]" />
        <PanelSkeleton shape="chart" className="h-[320px]" />
      </div>
      <PanelSkeleton className="h-[480px]" />
    </div>
  );
}

const optional = <T,>(p: Promise<T>): Promise<T | null> =>
  p.catch((e: unknown) => {
    unstable_rethrow(e);
    return null;
  });

async function Body({ tab, category, pathname, searchParams }: { tab: LiveTab; category?: string; pathname: string; searchParams: Promise<ParamsInput> }) {
  let scoped: Awaited<ReturnType<typeof scopedTrades>>;
  try {
    scoped = await scopedTrades(pathname, searchParams);
  } catch (e) {
    unstable_rethrow(e);
    return <FiguresUnavailable label="Reports" what="Your reports" />;
  }
  const { dataset, filtered, range, today } = scoped;
  if (!dataset.trades.length) return <ReportsEmpty importHref="/import" addAccountHref="/settings/accounts/add" hasAccount={dataset.accounts.length > 0} />;
  const params = await searchParams;
  // Compare and Recaps take every trade (each group, each period picks its own); Calendar takes the
  // filters over its own month; every other tab the filters and the date range.
  const calendarMonth = tab === "calendar" ? monthFromParams(params, today) : null;
  let unranged: LiveTrade[] = [];
  if (tab === "calendar") {
    try {
      unranged = await filterWithInsights(pathname, dataset, { ...scoped.filter, from: undefined, to: undefined });
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Reports" what="Your calendar" />;
    }
  }
  const trades = ownSet(tab) ? dataset.trades : calendarMonth ? monthTrades(unranged, calendarMonth) : scoped.trades;
  if (!trades.length && !ownSet(tab) && tab !== "calendar") return <NoMatches />;
  const narrowed = ownSet(tab) ? false : tab === "calendar" ? filtered : filtered || range.preset !== "all";
  const notes: string[] = dataset.capped ? [`Reports cover your newest ${MAX_TRADES.toLocaleString("en-GB")} closed trades; older ones are left out.`] : [];
  const ledgersRead = tab === "performance" || tab === "overview" || tab === "calendar" || tab === "risk";
  const [ledgers, fills, saved, logged] = ledgersRead
    ? await Promise.all([optional(accountTradesFor(pathname)), loadFills(trades), optional(loadTradingSettings(pathname)), optional(journalDayCount(calendarMonth ? { from: `${monthKeyOf(calendarMonth)}-01`, to: monthEndOf(calendarMonth) } : range))])
    : [null, null, null, null];
  // An unread ledger leaves every balance figure out, never guessed from the base balance.
  const balances = liveBalances(dataset, trades, ledgers && !ledgers.failed ? ledgers.trades : null, filtered);
  const figures = ledgersRead
    ? liveReportsFigures(trades, balances, { fills, filtered, dailyStopPct: saved?.settings?.risk.dailyStopPct ?? null, ...(logged !== null ? { loggedDays: logged } : {}) })
    : // Tags and Models read no balance: the summary figures are only the provider's frame.
      reportsFigures({ trades, openingBalance: null, breakevenR: balances.breakevenR });
  if (!balances.single) notes.push(ledgersRead ? "Your selected accounts use different currencies, so money, % and the drawdown aren't shown. Pick accounts in one currency." : "Your selected accounts use different currencies, so money and % aren't shown. Pick accounts in one currency.");
  if (tab === "performance" || tab === "overview" || tab === "calendar") {
    if (!balances.single) {
      // Said above (Q93).
    } else if (!ledgers || ledgers.failed) notes.push("Your balance couldn't be read just now, so the drawdown isn't shown. Reload the page to try again.");
    if (!fills) notes.push("Your fills couldn't be read just now, so the drawdown counts each trade at its close.");
    if (filtered) notes.push("The daily drawdown shows with no filters other than dates: it compares a whole day with your daily stop.");
    if (!saved) notes.push("Your daily stop couldn't be read just now, so the daily drawdown isn't compared with it.");
    if (balances.drawdownFrom) notes.push(`Drawdown counts from the reset on ${balances.drawdownFrom.at.toISOString().slice(0, 10)}.`);
  }

  let body: LiveReportsBody;
  // N05: the cost figures on Models and on the Mistakes tag report open their evidence.
  let evidence: { models: readonly ModelReportLine[]; mistakesCategory: string | null } | null = null;
  if (tab === "tags") {
    let categories: Awaited<ReturnType<typeof categoriesFor>>;
    let descriptions: Readonly<Record<string, string>>;
    let mistakesCategory: string | null;
    try {
      categories = await categoriesFor(pathname);
      const { library } = await loadLibrary(pathname);
      descriptions = tagDescriptions(library);
      mistakesCategory = mistakesCategoryOf(library);
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Tag report" what="Your tag report" />;
    }
    const report = liveTagReport(trades, categories, category ?? "", balances.breakevenR);
    if (report?.mistakes && dataset.unreadableGrades)
      notes.push(`${dataset.unreadableGrades} ${dataset.unreadableGrades === 1 ? "grade" : "grades"} couldn't be read, so ${dataset.unreadableGrades === 1 ? "its trade is" : "their trades are"} left out of the clean baseline.`);
    if (!report) return <FiguresUnavailable label="Tag report" what="This tag category" />;
    body = { tab, report, categories: categories.map(({ id, label }) => ({ id, label })), basePath: "/reports/tags/", descriptions, query: carriedQuery(await searchParams) };
    if (report.mistakes) evidence = { models: [], mistakesCategory };
  } else if (tab === "models") {
    let library: Awaited<ReturnType<typeof loadLibrary>>;
    try {
      library = await loadLibrary(pathname);
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Models and rules" what="Your models" />;
    }
    if (dataset.unreadableGrades)
      notes.push(`${dataset.unreadableGrades} ${dataset.unreadableGrades === 1 ? "grade" : "grades"} couldn't be read, so the rule figures leave ${dataset.unreadableGrades === 1 ? "it" : "them"} out.`);
    const models = liveModelsReport(dataset, trades, library.entries.map((e) => e.model), balances.breakevenR);
    body = { tab, models };
    evidence = { models, mistakesCategory: mistakesCategoryOf(library.library) };
  } else if (tab === "compare") {
    const spec = buildFilterSpec(dataset.sources);
    // A group that asks for insights (5E-ii): the trades its other filters and dates select carry their insight keys first.
    const groups = COMPARE_GROUPS.map((g) => compareGroupInput(params, g, today, (p) => filterFromParams(p, dataset.tagIndex), spec));
    const asking = groups.filter((g) => g.filter.insights?.length);
    let compared: readonly LiveTrade[] = trades;
    if (asking.length) {
      const ids = new Set(asking.flatMap((g) => filterTrades(trades, { ...g.filter, insights: undefined, from: g.range.from, to: g.range.to }).map((t) => t.id)));
      const insights = await loadInsights(pathname, dataset, trades.filter((t) => ids.has(t.id)));
      const asked = asking.flatMap((g) => g.filter.insights ?? []);
      if (!insights || asked.some((k) => (insights.undecided as readonly string[]).includes(k))) notes.push("Insights couldn't be worked out just now, so a group that asks for one matches no trades.");
      else compared = withInsightKeys(trades, insights.list);
    }
    body = { tab, spec, ...liveCompare(compared, params, { spec, tagIndex: dataset.tagIndex, today, breakevenR: balances.breakevenR }) };
  } else if (tab === "calendar") {
    const shown = calendarMonth!;
    const journaledRead = await optional(journaledDays(shown.year, shown.month));
    const journaled = journaledRead ?? new Set<string>();
    if (!journaledRead) notes.push("Your journal couldn\u2019t be read just now, so journaled days aren\u2019t marked.");
    const yearTrades = unranged.filter((t) => t.day.startsWith(`${shown.year}-`));
    body = { tab, view: liveCalendar(yearTrades, { month: shown, today, breakevenR: balances.breakevenR, journaled, pathname, params }), statsLabel: `${MONTHS[shown.month - 1]} ${shown.year}` };
  } else if (tab === "recaps") {
    let library: Awaited<ReturnType<typeof loadLibrary>>;
    try {
      library = await loadLibrary(pathname);
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Recaps" what="Your recaps" />;
    }
    const viewed = await optional(recapViews());
    const input = {
      today,
      viewed: viewed ?? new Set<string>(),
      accountLabel: dataset.accounts.length === 1 ? dataset.accounts[0]!.name : `${dataset.accounts.length} accounts`,
      library: library.library,
      modelNames: new Map(library.entries.map((e) => [e.model.id, e.model.name])),
      grades: dataset.grades,
      riskChecks: dataset.riskChecks,
      breakevenR: balances.breakevenR,
      hrefBase: "/reports/recaps/",
      tradeHrefBase: "/trades/",
    };
    if (category) {
      // The recap's insights (5E-ii): worked out over its period's trades; left out if they can't be read.
      const period = parseRecapId(category);
      // A weekly recap covers Monday–Friday closes (Q165); a monthly one the whole month.
      const until = period ? (period.kind === "weekly" ? addDays(period.from, 4) : addDays(`${period.from.slice(0, 7)}-01`, daysInMonth(Number(period.from.slice(0, 4)), Number(period.from.slice(5, 7))) - 1)) : "";
      const inPeriod = period ? trades.filter((t) => t.day >= period.from && t.day <= until) : [];
      const insights = inPeriod.length ? await loadInsights(pathname, dataset, inPeriod) : { list: [], undecided: [] };
      if (insights === null) notes.push("Insights couldn't be worked out just now, so this recap leaves them out.");
      else if (insights.undecided.length) notes.push("Some insights (Near your daily stop, Perfect day) couldn't be decided just now, so the counts may leave them out.");
      const recap = liveRecap(trades, category, {
        ...input,
        backHref: "/reports/recaps",
        insights: insights?.list ?? [],
        insightHref: (key, from, to) => `/trades?${new URLSearchParams({ insight: key, range: "custom", from, to }).toString()}`,
      });
      // Not due (or no such period): a page that doesn't exist, never a read failure.
      if (!recap) notFound();
      body = { tab: "recap", recap, markViewed: !recap.viewed };
    } else body = { tab, recaps: liveRecapList(trades, input) };
    if (!viewed) notes.push("Which recaps you\u2019ve opened couldn\u2019t be read just now, so every recap shows as New.");
    notes.push("Recaps cover the accounts you\u2019ve selected, whatever the filters; each covers its own week or month.");
  } else if (isToolTab(tab)) {
    // The tools (5F-ii) take the header's filters and dates, and their own controls from the URL; every figure is in R.
    const modelNames = new Map(dataset.sources.models.map((m) => [m.id, m.name] as const));
    // A builder that throws on odd data shows the tool's "couldn't be read" state, never takes the page down.
    try {
    if (tab === "what-if") {
      const controls = whatIfControls(params);
      const prices = controls.targetR !== null ? (trades.length > MAX_PRICE_TRADES ? "too-many" : await loadToolPrices(trades)) : null;
      if (prices === "too-many") notes.push(`Exit prices are read for up to ${MAX_PRICE_TRADES.toLocaleString("en-GB")} trades, so this target is judged on each trade's gross R. Narrow the dates to judge it on prices.`);
      else if (controls.targetR !== null && !prices) notes.push("Exit prices couldn't be read just now, so the target is judged on each trade's gross R.");
      body = {
        tab,
        view: whatIfView(trades, params, {
          models: dataset.sources.models,
          breakevenR: balances.breakevenR,
          ...(prices && prices !== "too-many" ? { exitR: (t: LiveTrade) => prices.exitR.get(t.id) ?? null, mfeR: (t: LiveTrade) => prices.mfeR.get(t.id) ?? null } : {}),
        }),
      };
    } else if (tab === "pivot") {
      body = {
        tab,
        view: pivotView(trades, params, {
          categories: dataset.sources.tagCategories.map((c) => ({ id: c.id, label: c.label })),
          modelName: (id) => (id ? (modelNames.get(id) ?? "Deleted model") : "No model"),
          breakevenR: balances.breakevenR,
        }),
      };
    } else body = { tab, view: customStatsView(trades, params, balances.breakevenR, (t) => `/trades/${t.id}`) };
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Reports" what="This tool" />;
    }
  } else if (isBucket(tab)) {
    let library: Awaited<ReturnType<typeof loadLibrary>>;
    try {
      library = await loadLibrary(pathname);
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Report" what="This report" />;
    }
    const days = trades.map((t) => t.day).sort();
    const scores = tab === "psychology" ? await optional(dayScores({ from: days[0], to: days.at(-1) })) : null;
    if (tab === "psychology" && !scores) notes.push("Your journal couldn\u2019t be read just now, so mood, sleep and confidence aren\u2019t shown.");
    if (tab === "risk" && filtered) notes.push("Days past your daily stop show with no filters other than dates: they compare a whole day with your stop.");
    const buckets: LiveBucketBody = liveBuckets(tab, trades, {
      breakevenR: balances.breakevenR,
      riskChecks: dataset.riskChecks,
      emotions: dataset.emotions,
      library: library.library,
      modelNames: new Map(library.entries.map((e) => [e.model.id, e.model.name])),
      ...(figures.dailyDrawdown ? { dayDips: figures.dailyDrawdown.list } : {}),
      dailyStopPct: saved?.settings?.risk.dailyStopPct ?? null,
      ...(scores ? { dayScores: scores } : {}),
    });
    // Day & time carries the two scatter plots (UI upgrade PR 2), in your zone.
    body = buckets.tab === "day-time" && buckets.scatter ? { ...buckets, scatter: { ...buckets.scatter, zoneLabel: dataset.timeZone }, closeHref: "/today/close" } : { ...buckets, closeHref: "/today/close" };
  } else body = tab === "performance" ? { tab } : { tab: "overview" };

  const view = (
    <>
    {/* Compare and Recaps pick their own trades, so nothing is claimed about their figures. */}
    {ownSet(tab) ? null : (
      <Suspense fallback={null}>
        <MovedStopsLine pathname={pathname} trades={trades.map((t) => ({ id: t.id, r: t.r, unconfirmed: t.stopConfirmed === false }))} />
      </Suspense>
    )}
    <LiveReportsView
      value={{ figures, startBalance: balances.startBalance, balanceUnread: balances.single && ledgersRead && (!ledgers || ledgers.failed), periodLabel: calendarMonth ? `${MONTHS[calendarMonth.month - 1]} ${calendarMonth.year}` : range.label, tradeHrefBase: "/trades/", dayHrefBase: "/trades/day#day-", dayAnchor: "key" }}
      body={body}
      scope={narrowed ? { trades: trades.length, rangeLabel: range.label } : null}
      notes={notes}
      performancePreview
    />
    </>
  );
  if (!evidence) return view;
  const sheet = await liveEvidenceView({
    ref: evidenceRefOf(params),
    dataset,
    trades,
    models: evidence.models,
    mistakesCategory: evidence.mistakesCategory,
    scope: liveEvidenceScope(dataset, range.label, filtered),
    carried: carriedQuery(params),
  });
  return (
    <EvidenceLinks mistakeIds={mistakeIdsOf(dataset, evidence.mistakesCategory)}>
      {view}
      <EvidenceSheet view={sheet} />
    </EvidenceLinks>
  );
}
