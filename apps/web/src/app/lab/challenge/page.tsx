import { AccountSelector } from "@/components/accounts/account-selector";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { HomeHeader } from "@/components/home-next-step";
import { AppShell } from "@/components/shell/app-shell";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { FTMO_CHALLENGE } from "@/lab/challenge-data";
import { FTMO_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";

/** The challenge widget on the signed-in Dashboard, for the fixture account after the fixture month. */
export default function LabChallenge() {
  return (
    <AppShell active="dashboard" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <HomeHeader
        mixed={false}
        controls={
          <>
            <AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id]} />
            <ViewModeSwitch currency="USD" />
          </>
        }
      />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ChallengeCard name={FTMO_ACCOUNT.name} subtitle="FTMO · Challenge · USD" currency="USD" view={FTMO_CHALLENGE} />
        </div>
      </div>
    </AppShell>
  );
}
