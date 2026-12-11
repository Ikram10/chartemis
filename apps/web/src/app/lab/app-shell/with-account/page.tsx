import type { Route } from "next";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, ChallengeGrid, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { LabGettingStarted } from "@/components/dashboard/lab-setup";
import { TodayCard } from "@/components/dashboard/today-card";
import { SessionSettingsProvider } from "@/components/shell/session-settings";
import { StreakProvider } from "@/components/shell/streak-indicator";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_TODAY_LINKS, SETUP_STATES } from "@/lab/app-shell-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";

/**
 * The real signed-in Dashboard once the first account exists and before any trade: Getting started
 * at 1 of 5, and a Today card with what the account can still lose today (money only: no Risk per
 * trade yet, so no R).
 */
export default function LabAppShellWithAccount() {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const state = SETUP_STATES.firstAccount;
  // No sessions saved yet, so no session moon, as in the real app (C6).
  return (
    <SessionSettingsProvider settings={null}>
      <StreakProvider streak={null}>
      <AppDashboard
        now={LAB_NOW}
        account={<AccountSelector accounts={options} value="all" />}
        viewMode={<ViewModeSwitch currency="USD" />}
        gettingStarted={<LabGettingStarted steps={state.steps} />}
        kpis={null}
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
        nextStep={<DashboardNextStep activeAccounts={1} totalAccounts={1} accountsPath="/lab/app-shell/accounts" importPath="/lab/import" addTradePath="/lab/add-trade" guided />}
      />
    </StreakProvider>
    </SessionSettingsProvider>
  );
}
