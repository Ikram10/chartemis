import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { HomeHeader, HomeNextStep } from "@/components/home-next-step";
import { AppShell } from "@/components/shell/app-shell";

/** The real signed-in Dashboard once an account exists and before any trade. */
export default function LabAppShellWithAccount() {
  return (
    <AppShell active="dashboard" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <HomeHeader />
        <section aria-label="Getting started" className="card-surface">
          <HomeNextStep activeAccounts={1} totalAccounts={1} accountsPath="/lab/app-shell/accounts" />
        </section>
      </div>
    </AppShell>
  );
}
