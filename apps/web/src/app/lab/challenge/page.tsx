import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, ChallengeGrid, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { FTMO_CHALLENGE } from "@/lab/challenge-data";
import { FTMO_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";

/** The challenge widget on the signed-in Dashboard, for the fixture account after the fixture month. */
export default function LabChallenge() {
  return (
    <AppDashboard
      now={LAB_NOW}
      account={<AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id]} />}
      viewMode={<ViewModeSwitch currency="USD" />}
      cards={
        <ChallengeGrid>
          <ChallengeCard name={FTMO_ACCOUNT.name} subtitle="FTMO · Challenge · USD" currency="USD" view={FTMO_CHALLENGE} />
        </ChallengeGrid>
      }
      nextStep={<DashboardNextStep activeAccounts={2} totalAccounts={3} accountsPath="/lab/app-shell/accounts" />}
    />
  );
}
