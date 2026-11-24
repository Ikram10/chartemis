import { ChallengeCard } from "@/components/accounts/challenge-card";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { HomeHeader } from "@/components/home-next-step";
import { AppShell } from "@/components/shell/app-shell";
import { CHALLENGE_STATES } from "@/lab/challenge-data";

/** Every challenge state on sample accounts: day one, a limit hit, needs live equity, a limit above the base. */
export default function LabChallengeStates() {
  return (
    <AppShell active="dashboard" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <HomeHeader />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {CHALLENGE_STATES.map((s) => (
            <ChallengeCard key={s.id} name={s.name} subtitle={s.subtitle} currency="USD" view={s.view} sample />
          ))}
        </div>
      </div>
    </AppShell>
  );
}
