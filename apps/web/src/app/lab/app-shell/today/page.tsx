import type { Route } from "next";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, ChallengeGrid, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { TodayCard } from "@/components/dashboard/today-card";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_TODAY_LINKS, SETUP_STATES } from "@/lab/app-shell-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";

/**
 * The real signed-in Dashboard set up and before the first trade: the London/NY FX setup and the
 * FTMO account. Getting started is done, so it's gone; the Today card shows the account's buffer in
 * money and R, your risk per trade, the next session and your rules.
 */
export default function LabAppShellToday() {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const state = SETUP_STATES.setUp;
  return (
    <AppDashboard
      now={LAB_NOW}
      account={<AccountSelector accounts={options} value="all" />}
      viewMode={<ViewModeSwitch currency="USD" />}
      today={<TodayCard settings={state.settings} accounts={state.accounts} now={LAB_NOW} links={LAB_TODAY_LINKS} tradesToday={0} />}
      cards={
        <ChallengeGrid>
          {state.accounts.map((a) => (
            <ChallengeCard
              key={a.id}
              name={a.name}
              subtitle={`${FTMO_ACCOUNT.firm} · Challenge · ${a.currency}`}
              href={`/lab/settings/accounts/${a.id}` as Route}
              riskHref="/lab/settings/risk"
              riskNotSet={state.settings === null}
              currency={a.currency}
              view={a.view}
              noTrades
              hideToday
            />
          ))}
        </ChallengeGrid>
      }
      nextStep={<DashboardNextStep activeAccounts={1} totalAccounts={1} accountsPath="/lab/app-shell/accounts" importPath="/lab/import" addTradePath="/lab/add-trade" />}
    />
  );
}
