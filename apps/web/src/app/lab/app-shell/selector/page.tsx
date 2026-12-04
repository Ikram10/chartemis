import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, DashboardNextStep, MixedNotice } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { AccountSelector } from "@/components/accounts/account-selector";
import { FTMO_ACCOUNT, LAB_GBP_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";

/** The account selector open, with a USD and a GBP account chosen: the mixed-currency state (Q93). */
export default function LabAccountSelector() {
  return (
    <AppDashboard
      now={LAB_NOW}
      account={<AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id, LAB_GBP_ACCOUNT.id]} defaultOpen />}
      viewMode={<ViewModeSwitch currency="mixed" currencies={["USD", "GBP"]} />}
      notice={<MixedNotice currencies={["USD", "GBP"]} />}
      nextStep={<DashboardNextStep activeAccounts={2} totalAccounts={3} accountsPath="/lab/app-shell/accounts" importPath="/lab/import" addTradePath="/lab/add-trade" />}
    />
  );
}
