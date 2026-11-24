import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";

/** The real signed-in Dashboard on day one, with no account yet. Fixture data; nothing is saved. */
export default function LabAppShell() {
  return <AppDashboard now={LAB_NOW} account={null} viewMode={<ViewModeSwitch />} nextStep={<DashboardNextStep activeAccounts={0} totalAccounts={0} accountsPath="/lab/settings/accounts" />} />;
}
