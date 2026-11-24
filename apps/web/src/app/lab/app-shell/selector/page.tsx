import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { HomeHeader, HomeNextStep } from "@/components/home-next-step";
import { AppShell } from "@/components/shell/app-shell";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { FTMO_ACCOUNT, LAB_GBP_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";

/** The account selector open, with a USD and a GBP account chosen: the mixed-currency state (Q93). */
export default function LabAccountSelector() {
  return (
    <AppShell active="dashboard" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <HomeHeader
          mixed
          currencies={["USD", "GBP"]}
          controls={
            <>
              <AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id, LAB_GBP_ACCOUNT.id]} defaultOpen />
              <ViewModeSwitch currency="mixed" currencies={["USD", "GBP"]} />
            </>
          }
        />
        <section aria-label="Getting started" className="card-surface">
          <HomeNextStep activeAccounts={2} totalAccounts={3} accountsPath="/lab/app-shell/accounts" />
        </section>
      </div>
    </AppShell>
  );
}
