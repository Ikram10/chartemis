import { AppDashboard } from "@/components/dashboard/app-dashboard";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { EmptyKpiRow, LiveKpis, type KpiFigures } from "@/components/dashboard/live-kpis";
import { Greyed } from "@/components/filters/filter-scope";
import { TodayBanner } from "@/components/today/today-banner";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { SETUP_STATES } from "@/lab/app-shell-data";
import { LAB_TRADED_ACCOUNT } from "@/lab/app-shell-trades";
import { tightestBuffer, todayView } from "@/lib/today/today";

const BASE_KPIS: KpiFigures = {
  trades: 12,
  withR: 12,
  netR: 10.57,
  netMoney: 10570,
  netPct: 10.57,
  grossPips: 194.2,
  currency: "USD",
  winRatePct: 41.7,
  wins: 5,
  breakevens: 3,
  losses: 4,
  profitFactor: 3.54,
  grossWinR: 14.72,
  grossLossR: 4.15,
  expectancyR: 0.88,
  dayWinPct: 60,
  days: 10,
  dayWins: 6,
  dayBreakevens: 1,
  dayLosses: 3,
  dayBreakevenR: 0.1,
  avgWinR: 2.94,
  avgLossR: -1.04,
};

const NEGATIVE_KPIS: KpiFigures = {
  ...BASE_KPIS,
  netR: -4.85,
  netMoney: -4850,
  netPct: -4.85,
  grossPips: -82.4,
  winRatePct: 25,
  wins: 3,
  breakevens: 1,
  losses: 8,
  profitFactor: 0.42,
  grossWinR: 3.5,
  grossLossR: 8.35,
  expectancyR: -0.4,
  avgWinR: 1.17,
  avgLossR: -1.04,
};

const NO_LOSS_KPIS: KpiFigures = {
  ...BASE_KPIS,
  trades: 6,
  withR: 6,
  netR: 9.4,
  netMoney: 9400,
  netPct: 9.4,
  winRatePct: 83.3,
  wins: 5,
  breakevens: 1,
  losses: 0,
  profitFactor: null,
  grossWinR: 9.4,
  grossLossR: 0,
  expectancyR: 1.57,
  avgWinR: 1.88,
  avgLossR: null,
};

const MISSING_R_KPIS: KpiFigures = {
  ...BASE_KPIS,
  trades: 15,
  withR: 10,
  netR: 6.2,
  netMoney: 8420,
  netPct: 8.42,
  wins: 5,
  breakevens: 1,
  losses: 4,
  winRatePct: 50,
  profitFactor: 2.55,
  grossWinR: 10.2,
  grossLossR: 4.0,
  expectancyR: 0.62,
  avgWinR: 2.04,
  avgLossR: -1.0,
};

const OUTLIER_KPIS: KpiFigures = {
  ...BASE_KPIS,
  trades: 47,
  withR: 36,
  netR: 135.23,
  netMoney: 124850.5,
  netPct: 124.85,
  grossPips: 1842.6,
  winRatePct: 11.1,
  wins: 4,
  breakevens: 2,
  losses: 30,
  profitFactor: 12.34,
  grossWinR: 148.9,
  grossLossR: 12.06,
  expectancyR: 3.76,
  avgWinR: 43.57,
  avgLossR: -1.22,
};

const MIXED_CURRENCY_KPIS: KpiFigures = {
  ...BASE_KPIS,
  currency: null,
  netMoney: null,
  netPct: null,
};

const LOW_SAMPLE_KPIS: KpiFigures = {
  ...BASE_KPIS,
  trades: 5,
  withR: 5,
  wins: 3,
  breakevens: 0,
  losses: 2,
  winRatePct: 60,
  netR: 3.1,
  netMoney: 3100,
  netPct: 3.1,
  profitFactor: 2.55,
  grossWinR: 5.1,
  grossLossR: 2.0,
  expectancyR: 0.62,
  avgWinR: 1.7,
  avgLossR: -1.0,
};

/**
 * V4A lab preview edge-state matrix: verifies Today strip states (clean 64px, closed, review+blocked,
 * unavailable limits) and KPI row edge states (empty, low-sample, negative, no-loss, missing-R,
 * long outlier values, mixed-currency).
 */
export default function LabDashboardSummaryStates() {
  const view = todayView({ now: LAB_NOW, settings: SETUP_STATES.setUp.settings, accounts: [LAB_TRADED_ACCOUNT], tradesToday: 1 });
  const buffer = tightestBuffer(view);

  return (
    <AppDashboard
      now={LAB_NOW}
      account={null}
      viewMode={<ViewModeSwitch currency="USD" />}
      today={
        <div className="flex flex-col gap-4">
          <TodayBanner
            label="Today, clean normal strip"
            prepared
            graded={false}
            closed={false}
            ungraded={1}
            href="/lab/app-shell/day"
            gradeHref="/lab/grade"
            room={buffer ? { buffer, account: null } : null}
            limitsHref="/lab/app-shell/day"
            nextNews={{ times: "13:30", name: "Core PCE", text: "No new entries 13:15–13:45", tone: "rule", href: "/lab/app-shell/day" }}
          />
          <TodayBanner
            label="Today, closed day"
            prepared
            graded
            closed
            ungraded={0}
            href="/lab/app-shell/day"
            gradeHref="/lab/grade"
          />
          <TodayBanner
            label="Today, review due and blocked session"
            prepared
            graded
            closed={false}
            ungraded={0}
            href="/lab/app-shell/day"
            gradeHref="/lab/grade"
            room={buffer ? { buffer, account: "FTMO 100k" } : null}
            session={{ next: null, blocked: "New York blocked today (FOMC)" }}
            review={{ href: "/lab/review" }}
            lastImport={{ text: "Last import 3 days ago", href: "/lab/import" }}
          />
          <TodayBanner
            label="Today, unavailable limits"
            prepared={false}
            graded={false}
            closed={false}
            ungraded={0}
            href="/lab/app-shell/day"
            gradeHref="/lab/grade"
            room={null}
            limitsHref="/lab/app-shell/day"
            session={{ next: "New York opens in 2h 12m", blocked: null }}
          />
        </div>
      }
      kpis={
        <div className="flex flex-col gap-6">
          <div data-state-case="empty">
            <h2 className="type-label mb-2 text-muted-foreground">Empty KPI row</h2>
            <EmptyKpiRow />
          </div>
          <div data-state-case="low-sample">
            <h2 className="type-label mb-2 text-muted-foreground">Low sample (under 10 trades, greyed)</h2>
            <Greyed when>
              <LiveKpis k={LOW_SAMPLE_KPIS} />
            </Greyed>
          </div>
          <div data-state-case="negative">
            <h2 className="type-label mb-2 text-muted-foreground">Negative period</h2>
            <LiveKpis k={NEGATIVE_KPIS} />
          </div>
          <div data-state-case="no-loss">
            <h2 className="type-label mb-2 text-muted-foreground">No-loss period</h2>
            <LiveKpis k={NO_LOSS_KPIS} />
          </div>
          <div data-state-case="missing-r">
            <h2 className="type-label mb-2 text-muted-foreground">Missing R (partial coverage)</h2>
            <LiveKpis k={MISSING_R_KPIS} />
          </div>
          <div data-state-case="outlier">
            <h2 className="type-label mb-2 text-muted-foreground">Outlier &amp; long financial values</h2>
            <LiveKpis k={OUTLIER_KPIS} />
          </div>
          <div data-state-case="mixed-currency">
            <h2 className="type-label mb-2 text-muted-foreground">Mixed currency</h2>
            <LiveKpis k={MIXED_CURRENCY_KPIS} />
          </div>
        </div>
      }
      nextStep={null}
    />
  );
}
