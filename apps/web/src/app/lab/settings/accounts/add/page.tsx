import { AccountFormView } from "@/components/settings/accounts";
import { SettingsShell } from "@/components/settings/settings-shell";
import { EMPTY_ACCOUNT, LAB_ACCOUNT_TYPES } from "@/lab/settings-data";

export default function LabSettingsAddAccount() {
  return (
    <SettingsShell active="accounts" hideViewMode title="Add account" description="Any prop firm, broker or personal account, with the firm's own rules.">
      <AccountFormView initial={EMPTY_ACCOUNT} types={LAB_ACCOUNT_TYPES} />
    </SettingsShell>
  );
}
