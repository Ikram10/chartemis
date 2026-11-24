import { Suspense } from "react";
import { AccountFormView } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { Skeleton } from "@/components/ui/skeleton";
import { addAccountType, saveAccount } from "@/lib/accounts/actions";
import { loadAccountTypes } from "@/lib/accounts/data";
import { emptyAccount } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";

export default function AddAccountPage() {
  return (
    <SettingsFrame active="accounts" hideViewMode title="Add account" description="Any prop firm, broker or personal account, with the firm's own rules." variant="app">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <AddAccount />
      </Suspense>
    </SettingsFrame>
  );
}

async function AddAccount() {
  const user = await requireUser("/settings/accounts/add");
  const types = await loadAccountTypes();
  return <AccountFormView initial={emptyAccount(user.id, types[0]?.id ?? "")} types={types} basePath="/settings" onSave={saveAccount} onAddType={addAccountType} />;
}
