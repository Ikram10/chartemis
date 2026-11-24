import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, ChallengeGrid, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { CHALLENGE_STATES } from "@/lab/challenge-data";

/** Every challenge state on sample accounts: day one, a limit hit, needs live equity, a limit above the base. */
export default function LabChallengeStates() {
  return (
    <AppDashboard
      now={LAB_NOW}
      account={null}
      viewMode={<ViewModeSwitch currency="USD" />}
      cards={
        <ChallengeGrid>
          {CHALLENGE_STATES.map((s) => (
            <ChallengeCard key={s.id} name={s.name} subtitle={s.subtitle} currency="USD" view={s.view} sample />
          ))}
        </ChallengeGrid>
      }
      nextStep={<DashboardNextStep activeAccounts={1} totalAccounts={1} accountsPath="/lab/app-shell/accounts" />}
    />
  );
}
