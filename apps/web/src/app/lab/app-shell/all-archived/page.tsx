import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_ARCHIVED_ACCOUNT, toSelectorAccount } from "@/lab/settings-data";

/** The real signed-in Dashboard when every account is archived. */
export default function LabAppShellAllArchived() {
  const options = [LAB_ARCHIVED_ACCOUNT].map(toSelectorAccount);
  return (
    <AppDashboard
      now={LAB_NOW}
      account={<AccountSelector accounts={options} value="all" placement="header" />}
      viewMode={<ViewModeSwitch />}
      nextStep={<DashboardNextStep activeAccounts={0} totalAccounts={1} accountsPath="/lab/app-shell/accounts" importPath="/lab/import" addTradePath="/lab/add-trade" />}
    />
  );
}
