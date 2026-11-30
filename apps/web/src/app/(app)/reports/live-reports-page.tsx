import "server-only";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { FiguresUnavailable } from "@/components/dashboard/app-dashboard";
import { FilterChips, FilterControls } from "@/components/filters/filter-bar";
import { NoMatches } from "@/components/filters/filter-scope";
import { LIVE_REPORTS_TABS, LiveReportsView, ReportsEmpty, type LiveReportsBody } from "@/components/reports/live-reports-view";
import { ReportsNav, type ReportsTab } from "@/components/reports/reports-nav";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { loadDataset, MAX_TRADES } from "@/lib/analytics/dataset";
import { carriedQuery, type ParamsInput } from "@/lib/analytics/filter-params";
import { loadFills } from "@/lib/analytics/fills-read";
import { scopedTrades } from "@/lib/analytics/scope";
import { accountTradesFor } from "@/lib/dashboard/views";
import { liveBalances } from "@/lib/dashboard/live-figures";
import { loadLibrary } from "@/lib/models/data";
import { reportCategories, tagDescriptions } from "@/lib/reports/live-categories";
import { liveModelsReport, liveReportsFigures, liveTagReport } from "@/lib/reports/live-figures";
import { journalDayCount } from "@/lib/reports/live";
import { reportsFigures } from "@/lib/reports/figures";
import { loadTradingSettings } from "@/lib/settings/data";

export type LiveTab = Exclude<ReportsTab, "compare" | "calendar" | "recaps">;

export const reportsPath = (tab: LiveTab, category?: string) => (tab === "tags" ? `/reports/tags/${category}` : `/reports/${tab}`);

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
    <AppShell active="reports" variant="app">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Reports"
          slogan={
            <Suspense fallback={null}>
              <Slogan pathname={pathname} />
            </Suspense>
          }
          dateRange=""
          controls={<FilterControls pathname={pathname} />}
          chips={<FilterChips pathname={pathname} />}
          account={<AccountControl pathname={pathname} />}
          viewMode={<UnitControl pathname={pathname} />}
          actions={
            <Suspense fallback={<ReportsNav tab={tab} category={category} basePath="/reports" categories={[]} tabs={LIVE_REPORTS_TABS} />}>
              <Nav tab={tab} category={category} pathname={pathname} searchParams={searchParams} />
            </Suspense>
          }
        />
        <Suspense fallback={<BodySkeleton tab={tab} />}>
          <Body tab={tab} category={category} pathname={pathname} searchParams={searchParams} />
        </Suspense>
      </div>
    </AppShell>
  );
}

/** Q92: the Reports header slogan shows once there is data (its home is the Dashboard and Reports header). */
async function Slogan({ pathname }: { pathname: string }) {
  let has = false;
  try {
    has = (await loadDataset(pathname)).trades.length > 0;
  } catch (e) {
    unstable_rethrow(e);
  }
  return has ? <p className="type-label text-muted-foreground">Trust the data. Execute the edge.</p> : null;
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
    <AppShell active="reports" variant="app">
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
      <div aria-hidden className="card-surface h-24" />
      <div aria-hidden className="grid gap-6 xl:grid-cols-2">
        <div className="card-surface h-[320px]" />
        <div className="card-surface h-[320px]" />
      </div>
      <div aria-hidden className="card-surface h-[480px]" />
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
  const { dataset, trades, filtered, range } = scoped;
  if (!dataset.trades.length) return <ReportsEmpty importHref="/import" addAccountHref="/settings/accounts/add" hasAccount={dataset.accounts.length > 0} />;
  if (!trades.length) return <NoMatches />;
  const narrowed = filtered || range.preset !== "all";
  const notes: string[] = dataset.capped ? [`Reports cover your newest ${MAX_TRADES.toLocaleString("en-GB")} closed trades; older ones are left out.`] : [];
  const ledgersRead = tab === "performance" || tab === "overview";
  const [ledgers, fills, saved, logged] = ledgersRead
    ? await Promise.all([optional(accountTradesFor(pathname)), loadFills(trades), optional(loadTradingSettings(pathname)), optional(journalDayCount(range))])
    : [null, null, null, null];
  // An unread ledger leaves every balance figure out, never guessed from the base balance.
  const balances = liveBalances(dataset, trades, ledgers && !ledgers.failed ? ledgers.trades : null, filtered);
  const figures = ledgersRead
    ? liveReportsFigures(trades, balances, { fills, filtered, dailyStopPct: saved?.settings?.risk.dailyStopPct ?? null, ...(logged !== null ? { loggedDays: logged } : {}) })
    : // Tags and Models read no balance: the summary figures are only the provider's frame.
      reportsFigures({ trades, openingBalance: null, breakevenR: balances.breakevenR });
  if (!balances.single) notes.push(ledgersRead ? "Your selected accounts use different currencies, so money, % and the drawdown aren't shown. Pick accounts in one currency." : "Your selected accounts use different currencies, so money and % aren't shown. Pick accounts in one currency.");
  if (ledgersRead) {
    if (!balances.single) {
      // Said above (Q93).
    } else if (!ledgers || ledgers.failed) notes.push("Your balance couldn't be read just now, so the drawdown isn't shown. Reload the page to try again.");
    if (!fills) notes.push("Your fills couldn't be read just now, so the drawdown counts each trade at its close.");
    if (filtered) notes.push("The daily drawdown shows with no filters other than dates: it compares a whole day with your daily stop.");
    if (!saved) notes.push("Your daily stop couldn't be read just now, so the daily drawdown isn't compared with it.");
    if (balances.drawdownFrom) notes.push(`Drawdown counts from the reset on ${balances.drawdownFrom.at.toISOString().slice(0, 10)}.`);
  }

  let body: LiveReportsBody;
  if (tab === "tags") {
    let categories: Awaited<ReturnType<typeof categoriesFor>>;
    let descriptions: Readonly<Record<string, string>>;
    try {
      categories = await categoriesFor(pathname);
      descriptions = tagDescriptions((await loadLibrary(pathname)).library);
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Tag report" what="Your tag report" />;
    }
    const report = liveTagReport(trades, categories, category ?? "", balances.breakevenR);
    if (report?.mistakes && dataset.unreadableGrades)
      notes.push(`${dataset.unreadableGrades} ${dataset.unreadableGrades === 1 ? "grade" : "grades"} couldn't be read, so ${dataset.unreadableGrades === 1 ? "its trade is" : "their trades are"} left out of the clean baseline.`);
    if (!report) return <FiguresUnavailable label="Tag report" what="This tag category" />;
    body = { tab, report, categories: categories.map(({ id, label }) => ({ id, label })), basePath: "/reports/tags/", descriptions, query: carriedQuery(await searchParams) };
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
    body = { tab, models: liveModelsReport(dataset, trades, library.entries.map((e) => e.model), balances.breakevenR) };
  } else body = tab === "performance" ? { tab } : { tab: "overview" };

  return (
    <LiveReportsView
      value={{ figures, startBalance: balances.startBalance, periodLabel: range.label, tradeHrefBase: "/trades/", dayHrefBase: "/trades/day#day-", dayAnchor: "key" }}
      body={body}
      scope={narrowed ? { trades: trades.length, rangeLabel: range.label } : null}
      notes={notes}
    />
  );
}
