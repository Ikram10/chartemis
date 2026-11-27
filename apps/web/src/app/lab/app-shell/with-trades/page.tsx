import type { Route } from "next";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, ChallengeGrid, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { LiveKpis } from "@/components/dashboard/live-kpis";
import { TodayCard } from "@/components/dashboard/today-card";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_TODAY_LINKS, SETUP_STATES } from "@/lab/app-shell-data";
import { LAB_KPIS, LAB_TRADED_ACCOUNT } from "@/lab/app-shell-trades";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_LIST_ROWS } from "@/lab/app-shell-trades-list";

/**
 * The real signed-in Dashboard once trades are in (4B-iii-a): the fixture month through the same
 * ledger and KPI maths as the live page. The KPI row, the challenge card and the Today card show
 * real balances, buffers and trading days.
 */
export default function LabAppShellWithTrades() {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const state = SETUP_STATES.setUp;
  const a = LAB_TRADED_ACCOUNT;
  return (
    <AppDashboard
      now={LAB_NOW}
      account={<AccountSelector accounts={options} value="all" />}
      viewMode={<ViewModeSwitch currency="USD" />}
      period="All time"
      todayBelow={<TodayCard settings={state.settings} accounts={[a]} now={LAB_NOW} links={LAB_TODAY_LINKS} toGrade={{ count: LAB_LIST_ROWS.filter((t) => !t.graded).length, href: "/lab/grade" }} />}
      kpis={<LiveKpis k={LAB_KPIS} />}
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
      nextStep={<DashboardNextStep activeAccounts={1} totalAccounts={1} accountsPath="/lab/app-shell/accounts" hasTrades />}
    />
  );
}
