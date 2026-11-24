import { Suspense } from "react";
import { AccountTypes, ArchiveControl } from "@/components/settings/account-controls";
import { AccountsList } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { Skeleton } from "@/components/ui/skeleton";
import { addAccountType, renameAccountType, setAccountStatus } from "@/lib/accounts/actions";
import { loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";

export default function AccountsPage() {
  return (
    <SettingsFrame active="accounts" title="Accounts" description="Your trading accounts and each firm's rules." wide variant="app">
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Accounts />
      </Suspense>
    </SettingsFrame>
  );
}

async function Accounts() {
  await requireUser("/settings/accounts");
  const [types, accounts] = await Promise.all([loadAccountTypes(), loadAccounts()]);
  const typeName = new Map(types.map((t) => [t.id, t.name]));
  const rows = accounts.map((account) => ({
    account,
    typeName: typeName.get(account.typeId) ?? "",
    // No trades exist yet, so the balance is still the initial balance.
    balance: account.initialBalance,
  }));
  const rowActions = Object.fromEntries(accounts.map((a) => [a.id, <ArchiveControl key={a.id} id={a.id} name={a.name} status={a.status} onSetStatus={setAccountStatus} />]));
  return (
    <AccountsList rows={rows} basePath="/settings" rowActions={rowActions}>
      <AccountTypes types={types} onAdd={addAccountType} onRename={renameAccountType} />
    </AccountsList>
  );
}
