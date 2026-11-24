import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { FTMO_ACCOUNT } from "@/lab/settings-data";

/** The real signed-in Dashboard once an account exists and before any trade, with no firm limits set. */
export default function LabAppShellWithAccount() {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  return (
    <AppDashboard
      now={LAB_NOW}
      account={<AccountSelector accounts={options} value="all" />}
      viewMode={<ViewModeSwitch currency="USD" />}
      nextStep={<DashboardNextStep activeAccounts={1} totalAccounts={1} accountsPath="/lab/app-shell/accounts" />}
    />
  );
}
