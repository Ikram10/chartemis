import { TodayBanner } from "@/components/today/today-banner";
import { tightestBuffer, todayView } from "@/lib/today/today";
import { LAB_VIEWS } from "@/lib/views/types";
import type { Route } from "next";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, ChallengeGrid, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { LiveKpis } from "@/components/dashboard/live-kpis";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { StepsProvider } from "@/components/steps-context";
import { mixedStepsReason, PIP_STEPS, type PageSteps } from "@/lib/steps";
import { AccountSelector } from "@/components/accounts/account-selector";
import { SETUP_STATES } from "@/lab/app-shell-data";
import { LAB_KPIS, LAB_TRADED_ACCOUNT } from "@/lab/app-shell-trades";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_LIST_ROWS } from "@/lab/app-shell-trades-list";
import { Suspense, type ReactNode } from "react";
import { FilterScope, Greyed, NoMatches } from "@/components/filters/filter-scope";
import { isSmallSample } from "@/components/sample-size";
import { FilterBarPlaceholder, LiveFilterBar, LiveFilterChips } from "@/components/filters/live-filter-bar";
import { buildFilterSpec } from "@/lib/analytics/filter-params";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY, labKpisFor } from "@/lab/filter-data";
import { DashboardGrid } from "@/components/dashboard/dashboard-grid";
import { costlyRules } from "@/lib/dashboard/rule-cost";
import { LAB_MODELS_REPORT } from "@/lab/reports-figures";
import { SLUG_OF_TEMPLATE } from "@/lab/next-models-data";
import { LAB_JOURNALED, labDashboardFor } from "@/lab/dashboard-figures";
import { STARTING_BALANCE } from "@/lab/fixtures";
import { LabProgress } from "@/components/dashboard/dashboard";
import { ProgressAside } from "@/components/dashboard/progress-card";
import { labRuleToWatch } from "@/lab/review-data";
import { calendarMonth } from "@/lib/dashboard/figures";
import { monthFromParams, monthNav } from "@/lib/dashboard/month-param";
import { dateRangeFromParams } from "@/lib/analytics/filter-params";
import { EvidenceLinks } from "@/components/evidence/cost-button";
import { EvidenceSheet } from "@/components/evidence/evidence-sheet";
import { labEvidenceView } from "@/lab/evidence-data";

const SPEC = buildFilterSpec(LAB_FILTER_SOURCES);

/** The KPI row on the fixture trades the URL's filters and date range select (Phase 5A). */
async function FilteredKpis({ searchParams }: { searchParams: PageProps<"/lab/app-shell/with-trades">["searchParams"] }) {
  const { kpis, trades, narrowed, rangeLabel } = labKpisFor(await searchParams);
  if (!kpis) return <NoMatches />;
  return (
    <div className="flex flex-col gap-2">
      {narrowed ? <FilterScope trades={trades} rangeLabel={rangeLabel} note="The Today and challenge cards use every trade" /> : null}
      <Greyed when={narrowed && isSmallSample(trades)}>
        <LiveKpis k={kpis} />
      </Greyed>
    </div>
  );
}

const PATH = "/lab/app-shell/with-trades";

/** Rows 2–5 on the fixture trades the URL selects (Phase 5B): the live grid, the fixture month. */
async function FilteredWidgets({ searchParams }: { searchParams: PageProps<"/lab/app-shell/with-trades">["searchParams"] }) {
  const params = await searchParams;
  const { figures, narrowed } = labDashboardFor(params);
  if (!figures) return null;
  const range = dateRangeFromParams(params, LAB_FILTER_TODAY);
  const shown = monthFromParams(params, LAB_FILTER_TODAY, range.to);
  const nav = monthNav(PATH, params, shown);
  const isThisMonth = `${shown.year}-${String(shown.month).padStart(2, "0")}` === LAB_FILTER_TODAY.slice(0, 7);
  return (
    <EvidenceLinks>
      <Greyed when={narrowed && isSmallSample(figures.trades)}>
        <DashboardGrid
          figures={figures}
          startBalance={STARTING_BALANCE}
          tradeHrefBase="/lab/app-shell/trade/"
          progress={<LabProgress todayHref="/lab/app-shell/day" />}
          progressAside={<ProgressAside href="/lab/progress" />}
          calendar={{
            month: calendarMonth(figures.daily, shown.year, shown.month, LAB_JOURNALED),
            ...(isThisMonth ? { today: Number(LAB_FILTER_TODAY.slice(8, 10)) } : {}),
            nav: { prev: nav.prev as Route, next: nav.next as Route, current: nav.current as Route },
          }}
          // V1.1 P1-12 (F11): the fixture month is November, the lab's "this month".
          ruleCost={{
            rules: costlyRules(LAB_MODELS_REPORT),
            period: "November 2026",
            modelHref: Object.fromEntries(LAB_MODELS_REPORT.map((m) => [m.id, `/lab/models/${SLUG_OF_TEMPLATE[m.id as keyof typeof SLUG_OF_TEMPLATE]}/rules`])),
            reportHref: "/lab/app-shell/reports/models",
          }}
        />
      </Greyed>
      <EvidenceSheet view={labEvidenceView(params, { dashboard: true })} />
    </EvidenceLinks>
  );
}

/**
 * The real signed-in Dashboard once trades are in (4B-iii-a): the fixture month through the same
 * ledger and KPI maths as the live page. The KPI row, the challenge card and the Today card show
 * real balances, buffers and trading days.
 */
type LabParams = PageProps<"/lab/app-shell/with-trades">["searchParams"];

/**
 * `?steps=mixed` (pips and points: the pips view is off) or `?steps=tick` (every trade in ticks): the
 * page's price steps as the live Dashboard reads them from its trades (V1.2 P2-a). Pips otherwise.
 */
async function labSteps(searchParams: LabParams): Promise<PageSteps> {
  const v = (await searchParams).steps;
  return v === "mixed" ? { step: null, mixed: ["pip", "point"] } : v === "tick" ? { step: "tick", mixed: [] } : PIP_STEPS;
}

async function LabUnitSwitch({ searchParams }: { searchParams: LabParams }) {
  return <ViewModeSwitch currency="USD" steps={await labSteps(searchParams)} />;
}

async function LabSteps({ searchParams, children, notice = false }: { searchParams: LabParams; children: ReactNode; notice?: boolean }) {
  const steps = await labSteps(searchParams);
  return (
    <StepsProvider value={steps}>
      {notice && steps.step === null ? (
        <p className="type-label mb-2 text-muted-foreground" role="note">
          Pips view is off: {mixedStepsReason(steps)}. Figures read in R.
        </p>
      ) : null}
      {children}
    </StepsProvider>
  );
}

export default function LabAppShellWithTrades({ searchParams }: PageProps<"/lab/app-shell/with-trades">) {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const state = SETUP_STATES.setUp;
  const a = LAB_TRADED_ACCOUNT;
  return (
    <AppDashboard
      now={LAB_NOW}
      account={<AccountSelector accounts={options} value="all" />}
      viewMode={
        <Suspense fallback={<ViewModeSwitch currency="USD" />}>
          <LabUnitSwitch searchParams={searchParams} />
        </Suspense>
      }
      period="All time"
      controls={
        <Suspense fallback={<FilterBarPlaceholder />}>
          <LiveFilterBar spec={SPEC} today={LAB_FILTER_TODAY} views={{ screen: "dashboard", initial: LAB_VIEWS, local: true }} />
        </Suspense>
      }
      chips={
        <Suspense fallback={null}>
          <LiveFilterChips spec={SPEC} />
        </Suspense>
      }
      // V1.1 P1-12: the banner as the live Dashboard shows it, with a sample import reminder (F9); the stop signal is on /lab/app-shell/today/states.
      today={
        <TodayBanner
          prepared
          graded={false}
          closed={false}
          ungraded={LAB_LIST_ROWS.filter((t) => !t.graded).length}
          href="/lab/app-shell/day"
          gradeHref="/lab/grade"
          lastImport={{ text: "Last import 3 days ago", href: "/lab/import" }}
          room={(() => {
            // The Today card's hero (audit P0-3); the card itself is on Today (UI upgrade PR 2).
            const b = tightestBuffer(todayView({ now: LAB_NOW, settings: state.settings, accounts: [a], tradesToday: 1 }));
            return b ? { buffer: b, account: null } : null;
          })()}
          limitsHref="/lab/app-shell/day"
          session={(() => {
            const v = todayView({ now: LAB_NOW, settings: state.settings, accounts: [a], tradesToday: 1 });
            return { next: v.nextOpen, blocked: v.blocked };
          })()}
          watch={labRuleToWatch()}
          nextNews={{ times: "13:30", name: "Core PCE", text: "No new entries 13:15–13:45", tone: "rule", href: "/lab/app-shell/day" }}
        />
      }
      kpis={
        <Suspense fallback={<LiveKpis k={LAB_KPIS} />}>
          <LabSteps notice searchParams={searchParams}>
            <FilteredKpis searchParams={searchParams} />
          </LabSteps>
        </Suspense>
      }
      cards={
        <ChallengeGrid>
          <ChallengeCard
            name={a.name}
            subtitle={`${FTMO_ACCOUNT.firm} · Challenge · ${a.currency}`}
            href={`/lab/settings/accounts/${a.id}` as Route}
            riskHref="/lab/settings/risk"
            riskNotSet={false}
            currency={a.currency}
            view={a.view}
            hideToday
          />
        </ChallengeGrid>
      }
      widgets={
        <Suspense fallback={null}>
          <LabSteps searchParams={searchParams}>
            <FilteredWidgets searchParams={searchParams} />
          </LabSteps>
        </Suspense>
      }
      nextStep={<DashboardNextStep activeAccounts={1} totalAccounts={1} accountsPath="/lab/app-shell/accounts" hasTrades />}
    />
  );
}
