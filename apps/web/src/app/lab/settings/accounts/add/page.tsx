import { AccountFormView } from "@/components/settings/accounts";
import { SettingsShell } from "@/components/settings/settings-shell";
import { EMPTY_ACCOUNT } from "@/lab/settings-data";

export default function LabSettingsAddAccount() {
  return (
    <SettingsShell active="accounts" title="Add account" description="Any prop firm, broker or personal account, with the firm's own rules.">
      <AccountFormView initial={EMPTY_ACCOUNT} />
    </SettingsShell>
  );
}
