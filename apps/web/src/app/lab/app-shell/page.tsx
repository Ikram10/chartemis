import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { LabGettingStarted } from "@/components/dashboard/lab-setup";
import { SessionSettingsProvider } from "@/components/shell/session-settings";
import { StreakProvider } from "@/components/shell/streak-indicator";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { SETUP_STATES } from "@/lab/app-shell-data";

/** The real signed-in Dashboard on day one, with nothing set up. Getting started leads; there is no Today card yet. */
export default function LabAppShell() {
  // No sessions saved yet, so no session moon, as in the real app (C6).
  return (
    <SessionSettingsProvider settings={null}>
      <StreakProvider streak={null}>
      <AppDashboard
        now={LAB_NOW}
        account={null}
        viewMode={<ViewModeSwitch />}
        gettingStarted={<LabGettingStarted steps={SETUP_STATES.dayOne.steps} />}
        kpis={null}
        nextStep={<DashboardNextStep activeAccounts={0} totalAccounts={0} accountsPath="/lab/settings/accounts" guided />}
      />
    </StreakProvider>
    </SessionSettingsProvider>
  );
}
