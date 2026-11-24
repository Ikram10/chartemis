import { AccountsList } from "@/components/settings/accounts";
import { SettingsShell } from "@/components/settings/settings-shell";
import { ACCOUNTS, currentBalance } from "@/lab/settings-data";

export default function LabSettingsAccounts() {
  return (
    <SettingsShell active="accounts" title="Accounts" description="Your trading accounts and each firm's rules." wide>
      <AccountsList rows={ACCOUNTS.map((account) => ({ account, typeName: account.typeId, balance: currentBalance(account) }))} />
    </SettingsShell>
  );
}
