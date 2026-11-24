import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { HomeHeader, HomeNextStep } from "@/components/home-next-step";
import { AppShell } from "@/components/shell/app-shell";

/** The real signed-in Dashboard on day one, with no account yet. Fixture data; nothing is saved. */
export default function LabAppShell() {
  return (
    <AppShell active="dashboard" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <HomeHeader />
        <section aria-label="Getting started" className="card-surface">
          <HomeNextStep activeAccounts={0} totalAccounts={0} accountsPath="/lab/settings/accounts" />
        </section>
      </div>
    </AppShell>
  );
}
