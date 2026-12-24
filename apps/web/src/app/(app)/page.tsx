import type { Metadata } from "next";
import { Unread } from "@/components/unread";
import { PanelSkeleton } from "@/components/states";
import { wallTime } from "@chartemis/core";
import Link from "@/components/ui/link";
import { backupReminder } from "@/lib/backup/format";
import { loadLastBackup } from "@/lib/backup/last";
import { clearOpenPnl, saveOpenPnl } from "@/lib/accounts/open-actions";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { AccountControl, currenciesOf, UnitControl, WithSteps } from "@/components/accounts/header-controls";
import { ChallengeCardSkeleton, DashboardHint, NextStepSkeleton } from "@/components/accounts/skeletons";
import { AppDashboard, ChallengeGrid, DashboardNextStep, EmptyKpis, FiguresUnavailable, MixedNotice } from "@/components/dashboard/app-dashboard";
import { MovedStopsLine } from "@/components/trades/moved-stops-line";
import { LiveKpis } from "@/components/dashboard/live-kpis";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { TodayBanner } from "@/components/today/today-banner";
import { loadDayStatus, loadJournal } from "@/lib/journal/data";
import { ProgressAside, ProgressCardBody } from "@/components/dashboard/progress-card";
import { scoreTrend } from "@/lib/progress/view";
import { loadReviewDue, loadRuleToWatch } from "@/lib/review/live";
import { loadLastImport } from "@/lib/imports/last";
import { importReminder } from "@/lib/imports/reminder";
import { stopSignals, tightestBuffer, todayView } from "@/lib/today/today";
import { TodayCard } from "@/components/dashboard/today-card";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";
import { applyOnboardingSetup, dismissGettingStarted } from "@/lib/onboarding/actions";
import { loadSetupProgress } from "@/lib/onboarding/data";
import { showGettingStarted } from "@/lib/onboarding/steps";
import { loadTradingSettings } from "@/lib/settings/data";
import { countToGradeOnce } from "@/lib/grading/count";
import { StreamedContext } from "@/components/shell/page-title";
import { DashboardContext } from "@/components/shell/title-contexts";
import { kpiFigures } from "@/lib/trades/kpis";
import { loadWeekCalendar } from "@/lib/calendar/data";
import { nextNewsToday, todayNewsLines } from "@/lib/calendar/events";
import { accountTradesFor, challengeViewsFor } from "@/lib/dashboard/views";
import { FilterChips, FilterControls } from "@/components/filters/filter-bar";
import { filterWithInsights, scopedTrades } from "@/lib/analytics/scope";
import { carriedQuery, paramsWithRange } from "@/lib/analytics/filter-params";
import { MAX_TRADES } from "@/lib/analytics/dataset";
import { loadFills } from "@/lib/analytics/fills-read";
import { FilterScope, Greyed, NoMatches } from "@/components/filters/filter-scope";
import { isSmallSample } from "@/components/sample-size";
import { DashboardGrid } from "@/components/dashboard/dashboard-grid";
import type { RuleCostProps } from "@/components/dashboard/rule-cost-card";
import { costlyRules } from "@/lib/dashboard/rule-cost";
import { liveModelsReport } from "@/lib/reports/live-figures";
import { readLibrary } from "@/lib/models/data";
import { calendarMonth } from "@/lib/dashboard/figures";
import { journaledDays, liveDashboardFigures } from "@/lib/dashboard/live";
import { monthFromParams, monthKey, monthNav } from "@/lib/dashboard/month-param";
import type { Route } from "next";
import { EvidenceLinks } from "@/components/evidence/cost-button";
import { EvidenceSheet } from "@/components/evidence/evidence-sheet";
import { evidenceRefOf, liveEvidenceScope, liveEvidenceView, mistakesCategoryOf } from "@/lib/evidence/live";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * The signed-in Dashboard (the Gate D empty Dashboard plus the challenge cards). The frame draws at
 * once; each part that needs data streams in behind a placeholder of its own size. The parts share
 * one sign-in check and one fetch per request.
 */
export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <AppDashboard
      account={<AccountControl pathname="/" />}
      viewMode={<UnitControl pathname="/" withSteps />}
      notice={
        <Suspense fallback={null}>
          <Notice />
        </Suspense>
      }
      gettingStarted={
        <Suspense fallback={null}>
          <Setup />
        </Suspense>
      }
      today={
        <div className="flex flex-col gap-2 empty:hidden">
          <Suspense fallback={<PanelSkeleton shape="line" className="h-16" />}>
            <DashboardToday />
          </Suspense>
          <Suspense fallback={null}>
            <BackupLine />
          </Suspense>
        </div>
      }
      period="All time"
      context={
        <StreamedContext>
          <DashboardContext searchParams={searchParams} />
        </StreamedContext>
      }
      controls={<FilterControls pathname="/" />}
      chips={<FilterChips pathname="/" />}
      kpis={
        <Suspense fallback={null}>
          <WithSteps notice pathname="/">
            <Kpis searchParams={searchParams} />
          </WithSteps>
        </Suspense>
      }
      cards={
        <Suspense fallback={<ChallengeCardSkeleton />}>
          <Cards />
        </Suspense>
      }
      widgets={
        <Suspense fallback={<WidgetsSkeleton />}>
          <WithSteps pathname="/">
            <Widgets searchParams={searchParams} />
          </WithSteps>
        </Suspense>
      }
      nextStep={
        <Suspense fallback={<NextStepSkeleton />}>
          <NextStep />
        </Suspense>
      }
    />
  );
}

const data = async () => (await loadForUser("/", loadSelection)).data;

/** One quiet line once you have trades and your last backup is over a week old (readiness plan 2.1). */
async function BackupLine() {
  const [last, { trades, failed }] = await Promise.all([
    loadLastBackup("/").catch((e: unknown) => {
      unstable_rethrow(e);
      return "unread" as const;
    }),
    accountTrades(),
  ]);
  if (last === "unread" || failed || ![...trades.values()].some((t) => t.trades.length > 0)) return null;
  const reminder = backupReminder(last, new Date());
  return reminder ? (
    <p className="type-label px-1 text-muted-foreground">
      {reminder} ·{" "}
      <Link href={"/settings/backup" as Route} className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Back up your journal
      </Link>
    </p>
  ) : null;
}

async function Notice() {
  const { selection } = await data();
  return selection.currency === "mixed" ? <MixedNotice currencies={currenciesOf(selection.accounts)} /> : null;
}

/** The selected accounts' ledgers and closed live trades (Q81, Q86). None before settings are saved: no trade can exist yet. */
// The selected accounts' ledgers and per-account views, shared with Today (lib/dashboard/views).
const accountTrades = () => accountTradesFor("/");
const challengeViews = () => challengeViewsFor("/");

/**
 * The KPI row on the trades the URL's filters and date range select (Phase 5A), on the selected
 * accounts less backtest ones (Q125). The challenge and Today cards stay on every trade: limits are real.
 */
async function Kpis({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  let scoped: Awaited<ReturnType<typeof scopedTrades>>;
  try {
    scoped = await scopedTrades("/", searchParams);
  } catch (e) {
    unstable_rethrow(e);
    return <FiguresUnavailable />;
  }
  const { dataset, trades, filtered, range } = scoped;
  if (!dataset.trades.length) {
    // P1-7 / C7: hide the 5 empty "—" KPI boxes while Getting started is active so onboarding owns the screen.
    const progress = await loadSetupProgress("/");
    if (progress && showGettingStarted(progress.steps, progress.dismissed)) return null;
    return <EmptyKpis />;
  }
  if (!trades.length) return <NoMatches />;
  const accounts = dataset.accounts.map((a) => ({ currency: a.currency, breakevenR: a.breakevenR, startBalance: a.baseBalance, trades: trades.filter((t) => t.accountId === a.id) }));
  const narrowed = filtered || range.preset !== "all";
  return (
    <div className="flex flex-col gap-2">
      {narrowed ? <FilterScope trades={trades.length} rangeLabel={range.label} note="The Today and challenge cards use every trade" /> : null}
      {dataset.capped ? (
        <p className="type-label text-muted-foreground" role="status">
          Figures cover your newest {MAX_TRADES.toLocaleString("en-GB")} closed trades; older ones are left out.
        </p>
      ) : null}
      <Greyed when={narrowed && isSmallSample(trades.length)}>
        <LiveKpis k={kpiFigures(accounts)} />
      </Greyed>
      <Suspense fallback={null}>
        <MovedStopsLine pathname="/" trades={trades.map((t) => ({ id: t.id, r: t.r, unconfirmed: t.stopConfirmed === false }))} />
      </Suspense>
    </div>
  );
}




/** Reserve the premium grid tracks while the signed-in figures stream in. */
function WidgetsSkeleton() {
  return (
    <div aria-busy className="@container">
      <span className="sr-only">Loading your charts and scores</span>
      <div className="grid grid-cols-1 gap-3 @[760px]:grid-cols-2 @[760px]:gap-5 @[1080px]:grid-cols-3 @[1600px]:grid-cols-4">
        <PanelSkeleton shape="chart" className="h-[380px] @[760px]:col-span-2" />
        <PanelSkeleton shape="chart" className="h-[380px]" />
        <PanelSkeleton shape="chart" className="h-[360px]" />
        <PanelSkeleton shape="chart" className="h-[360px] @[760px]:col-start-2 @[760px]:row-start-2" />
        <PanelSkeleton shape="chart" className="h-[360px]" />
        <PanelSkeleton className="h-[320px] @[760px]:col-span-2 @[1600px]:col-span-1 @[1600px]:col-start-4 @[1600px]:row-start-1" />
        <PanelSkeleton className="h-[320px] @[760px]:col-span-2 @[1080px]:col-span-1" />
        <PanelSkeleton className="col-span-full h-[320px]" />
      </div>
    </div>
  );
}

/**
 * Rows 2–5 of the Dashboard (Phase 5B-ii) on the trades the URL selects: one dataset read, the
 * ledgers for the opening balance, and the calendar month's journal
 * days. Nothing before the first trade (the next-step card leads then).
 */
async function Widgets({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  let scoped: Awaited<ReturnType<typeof scopedTrades>>;
  let ledgers: Awaited<ReturnType<typeof accountTrades>>;
  try {
    [scoped, ledgers] = await Promise.all([scopedTrades("/", searchParams), accountTrades()]);
  } catch (e) {
    unstable_rethrow(e);
    return <FiguresUnavailable label="Dashboard charts" what="Your charts and scores" />;
  }
  const { dataset, trades, filtered, range, today } = scoped;
  if (!dataset.trades.length || !trades.length) return null;
  const params = await searchParams;
  const shown = monthFromParams(params, today, range.to);
  const nav = monthNav("/", params, shown);
  // The Progress card and the calendar's note icons are optional: a failed read hides only them.
  // Rules costing you most this calendar month, on the header's filters with the dates set to this
  // month (V1.1 P1-12, F11), so the card and the report it links to count the same trades.
  const thisMonth = today.slice(0, 7);
  const monthTrades = filterWithInsights("/", dataset, { ...scoped.filter, from: `${thisMonth}-01`, to: today }).catch((e: unknown) => {
    unstable_rethrow(e);
    return null;
  });
  // The Progress card is optional: a failed read shows a line in its place.
  const [journal, journaled, fills, library, costTrades] = await Promise.all([
    loadJournal("/").catch((e: unknown) => {
      unstable_rethrow(e);
      return null;
    }),
    journaledDays(shown.year, shown.month).catch((e: unknown) => {
      unstable_rethrow(e);
      return new Set<string>();
    }),
    loadFills(trades),
    // The rule cost card (V1.1 P1-12, F11) is optional too: a failed read leaves it out.
    readLibrary("/").catch((e: unknown) => {
      unstable_rethrow(e);
      return null;
    }),
    monthTrades,
  ]);
  // An unread ledger (or one past its row cap) leaves out the balance, drawdown and money axes, never guessed from the base.
  const bands = [...new Set(dataset.accounts.map((a) => a.breakevenR))];
  const costReport = library && costTrades ? liveModelsReport(dataset, costTrades, library.entries.map((e) => e.model), bands.length === 1 ? bands[0]! : 0.1) : null;
  const period = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${thisMonth}-01T00:00:00Z`));
  const monthQuery = carriedQuery(paramsWithRange(params, { preset: "this-month" }));
  const ruleCost: RuleCostProps | undefined =
    library && costReport
      ? {
          rules: costlyRules(costReport),
          period,
          modelHref: Object.fromEntries(library.entries.map((e) => [e.model.id, `/models/${e.slug}/rules`])),
          reportHref: `/reports/models?${monthQuery}`,
        }
      : undefined;
  // N05: a rule cost opens its evidence on the card's own trades (the header's filters, this month).
  const evidenceSheet =
    library && costReport && costTrades
      ? await liveEvidenceView({
          ref: evidenceRefOf(params),
          dataset,
          trades: costTrades,
          models: costReport,
          mistakesCategory: mistakesCategoryOf(library.library),
          scope: liveEvidenceScope(dataset, period, filtered),
          carried: monthQuery,
        })
      : null;
  const { figures, startBalance, balanceNote, drawdownNote } = liveDashboardFigures(dataset, trades, ledgers.failed ? null : ledgers.trades, { fills, filtered });
  const narrowed = filtered || range.preset !== "all";
  const notes = [
    ...(dataset.capped ? [`Charts cover your newest ${MAX_TRADES.toLocaleString("en-GB")} closed trades; older ones are left out.`] : []),
    ...(fills ? [] : ["Your fills couldn't be read just now, so the drawdown counts each trade at its close."]),
    ...(drawdownNote ? [drawdownNote] : []),
    ...(dataset.unreadableGrades ? [`${dataset.unreadableGrades} ${dataset.unreadableGrades === 1 ? "grade" : "grades"} couldn't be read, so Discipline leaves ${dataset.unreadableGrades === 1 ? "it" : "them"} out.`] : []),
  ];
  return (
    <EvidenceLinks>
      <Greyed when={narrowed && isSmallSample(trades.length)}>
        <DashboardGrid
          figures={figures}
          startBalance={startBalance}
          balanceNote={balanceNote}
          notes={notes}
          tradeHrefBase="/trades/"
          calendar={{
            month: calendarMonth(figures.daily, shown.year, shown.month, journaled),
            ...(monthKey(shown) === today.slice(0, 7) ? { today: Number(today.slice(8, 10)) } : {}),
            nav: { prev: nav.prev as Route, next: nav.next as Route, current: nav.current as Route },
          }}
          ruleCost={ruleCost}
          progressAside={<ProgressAside href="/progress" />}
          progress={
            journal && journal.settings && journal.progress ? (
              <ProgressCardBody cells={journal.progress.heatMap} today={journal.progress.today.score} todayHref="/today" norm={scoreTrend(journal.progress.days, journal.progress.today).average} />
            ) : (
              <Unread what="Your progress" />
            )
          }
        />
      </Greyed>
      <EvidenceSheet view={evidenceSheet} />
    </EvidenceLinks>
  );
}

async function Setup() {
  const progress = await loadSetupProgress("/");
  return progress && showGettingStarted(progress.steps, progress.dismissed) ? (
    <GettingStarted steps={progress.steps} setupHref="/models" onDismiss={dismissGettingStarted} onApplySetup={applyOnboardingSetup} showMarketDetails />
  ) : null;
}

/**
 * Single Today Suspense boundary (P1-2): once trades exist, renders only the slim TodayBanner
 * (Rule to watch remains on expanded Today) without running the dead TodayCard queries or flashing
 * a 160px skeleton. Before any trade exists, renders the full TodayCard for onboarding.
 */
async function DashboardToday() {
  const { trades } = await accountTrades();
  const hasTrades = [...trades.values()].some((t) => t.trades.length > 0);
  const optional = <T,>(p: Promise<T>, fallback: T) =>
    p.catch((e: unknown) => {
      unstable_rethrow(e);
      return fallback;
    });

  if (hasTrades) {
    let day: Awaited<ReturnType<typeof loadDayStatus>>;
    try {
      day = await loadDayStatus("/");
    } catch (e) {
      unstable_rethrow(e);
      return <FiguresUnavailable label="Today" what="Your day" />;
    }
    if (!day.settings) return null;
    const closed = day.entry.closedAt !== null;
    const now = new Date();
    const [views, lastImport, review, calendar] = await Promise.all([
      optional(challengeViews(), null),
      optional(loadLastImport(), null),
      loadReviewDue(day.today),
      optional(loadWeekCalendar(day.settings, now), null),
    ]);
    const newsLines = calendar?.status === "ok" ? todayNewsLines(calendar.week, day.settings.sessions) : [];
    const blocks = newsLines.flatMap((l) => (l.blocks ? [{ session: l.blocks, name: l.name }] : []));
    const clock = wallTime(now, day.settings.timeZone);
    const upcomingNews = nextNewsToday(newsLines, clock);
    const view = views
      ? todayView({
          now: clock,
          settings: day.settings,
          accounts: views.map(({ account, view }) => ({ id: account.id, name: account.name, currency: account.currency, active: account.status === "active", view })),
          tradesToday: day.summary.trades,
          blocks,
        })
      : null;
    const stop = view ? stopSignals(view) : [];
    const tightest = view ? tightestBuffer(view) : null;
    const reminder = importReminder(lastImport, now);
    return (
      <TodayBanner
        prepared={day.entry.planFirstSavedAt !== null}
        graded={day.summary.ungraded === 0 && (day.summary.trades > 0 || closed)}
        closed={closed}
        ungraded={day.summary.ungraded}
        href="/today"
        gradeHref="/grade"
        stop={closed ? [] : stop}
        lastImport={reminder ? { text: reminder, href: "/import" } : null}
        room={tightest && !closed ? { buffer: tightest, account: view!.buffers.length > 1 ? tightest.name : null, timeZone: day.settings.timeZone } : null}
        review={review}
        session={view && !closed ? { next: view.nextOpen, blocked: view.blocked } : null}
        limitsHref="/today"
        nextNews={!closed && upcomingNews ? { times: upcomingNews.times, name: upcomingNews.name, text: upcomingNews.text, tone: upcomingNews.tone, href: "/today" } : null}
      />
    );
  }

  const [saved, views, waiting, day] = await Promise.all([
    loadTradingSettings("/"),
    challengeViews(),
    data().then(({ selection }) => countToGradeOnce(selection.accounts.map((a) => a.id))),
    optional(loadDayStatus("/"), null),
  ]);
  if (!views) return <FiguresUnavailable label="Today" what="What your accounts can still lose today" />;
  const [calendar, watch] = await Promise.all([
    saved.settings ? optional(loadWeekCalendar(saved.settings, new Date()), null) : Promise.resolve(null),
    day?.settings ? optional(loadRuleToWatch("/", day.today), null) : Promise.resolve(null),
  ]);
  const news = saved.settings && calendar?.status === "ok" ? { lines: todayNewsLines(calendar.week, saved.settings.sessions), href: "/today" } : null;
  return (
    <TodayCard
      settings={saved.settings}
      initialNow={saved.settings ? wallTime(new Date(), saved.settings.timeZone) : undefined}
      accounts={views.map(({ account, view }) => ({ id: account.id, name: account.name, currency: account.currency, active: account.status === "active", view }))}
      links={{ accounts: "/settings/accounts" }}
      openActions={{ save: saveOpenPnl, clear: clearOpenPnl }}
      toGrade={waiting ? { count: waiting, href: "/grade" } : null}
      news={news}
      tradesToday={day?.settings ? day.summary.trades : null}
      watch={watch}
    />
  );
}

async function Cards() {
  const [{ selection }, saved, types, views] = await Promise.all([data(), loadTradingSettings("/"), loadForUser("/", loadAccountTypes).then((r) => r.data), challengeViews()]);
  // An account with no firm limit has no challenge card (it still shows your own stop on Today).
  const cards = views?.filter((c) => !c.view.empty) ?? null;
  if (!cards) return <FiguresUnavailable label="Challenge" what="Your accounts' balances and limits" />;
  const typeName = (id: string) => types.find((t) => t.id === id)?.name;
  const hint = <DashboardHint cards={cards.length} accounts={selection.accounts.length > 0} />;
  if (!cards.length) return hint;
  return (
    <ChallengeGrid>
      {hint}
      {cards.map(({ account, view, noTrades }) => (
        <ChallengeCard
          key={account.id}
          name={account.name}
          // As on the account page: firm · type · currency (Stage left the form in 3R-ii-b).
          subtitle={[account.firm, typeName(account.typeId), account.currency, account.status === "archived" ? "Archived" : ""].filter(Boolean).join(" · ")}
          href={`/settings/accounts/${account.id}`}
          riskHref="/settings/risk"
          riskNotSet={saved.settings === null}
          currency={account.currency}
          view={view}
          noTrades={noTrades}
          hideToday
          accountId={account.id}
          timeZone={saved.settings?.timeZone}
          openActions={{ save: saveOpenPnl, clear: clearOpenPnl }}
        />
      ))}
    </ChallengeGrid>
  );
}

async function NextStep() {
  // Live accounts only (V1.2 P0-1): a backtest account alone leaves the Dashboard waiting for a live one.
  const [{ liveAccounts }, progress, { trades, failed }] = await Promise.all([data(), loadSetupProgress("/"), accountTrades()]);
  return (
    <DashboardNextStep
      activeAccounts={liveAccounts.filter((a) => a.status === "active").length}
      totalAccounts={liveAccounts.length}
      accountsPath="/settings/accounts"
      guided={progress ? showGettingStarted(progress.steps, progress.dismissed) : false}
      // Unread trades never read as "no trades yet".
      hasTrades={failed || [...trades.values()].some((t) => t.trades.length > 0)}
    />
  );
}
