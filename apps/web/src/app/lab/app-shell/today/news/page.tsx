import type { Route } from "next";
import { AppDashboard, ChallengeGrid } from "@/components/dashboard/app-dashboard";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { TodayCard } from "@/components/dashboard/today-card";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_TODAY_LINKS, SETUP_STATES } from "@/lab/app-shell-data";
import { LAB_NEWS_LINES, LAB_NEWS_NOW } from "@/lab/calendar-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";

/**
 * 4D-ii: the Dashboard's Today card on Wed 9 Dec 2026 (sample schedules fetched 28 Nov), with
 * "News today": the BoC decision as a warning, the FOMC statement and press conference blocking a session.
 */
export default function LabAppShellTodayNews() {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const state = SETUP_STATES.setUp;
  return (
    <AppDashboard
      now={LAB_NEWS_NOW}
      account={<AccountSelector accounts={options} value="all" />}
      viewMode={<ViewModeSwitch currency="USD" />}
      today={<TodayCard settings={state.settings} accounts={state.accounts} now={LAB_NEWS_NOW} links={LAB_TODAY_LINKS} tradesToday={0} news={{ lines: LAB_NEWS_LINES, href: "/lab/app-shell/day" }} />}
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
      nextStep={null}
    />
  );
}
