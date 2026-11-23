import { AccountsList } from "@/components/settings/accounts";
import { SettingsShell } from "@/components/settings/settings-shell";

export default function LabSettingsAccounts() {
  return (
    <SettingsShell active="accounts" title="Accounts" description="Your trading accounts and each firm's rules." wide>
      <AccountsList />
    </SettingsShell>
  );
}
