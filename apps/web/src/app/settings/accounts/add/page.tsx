import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountFormView } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { FormSkeleton } from "@/components/accounts/skeletons";
import { addAccountType, saveAccount } from "@/lib/accounts/actions";
import { loadAccountTypes } from "@/lib/accounts/data";
import { emptyAccount } from "@/lib/accounts/model";
import { loadForUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "Add account · Settings" };

export default function AddAccountPage() {
  return (
    <SettingsFrame active="accounts" hideViewMode title="Add account" description="Any prop firm, broker or personal account, with the firm's own rules." variant="app">
      <Suspense fallback={<FormSkeleton />}>
        <AddAccount />
      </Suspense>
    </SettingsFrame>
  );
}

async function AddAccount() {
  const { user, data: types } = await loadForUser("/settings/accounts/add", loadAccountTypes);
  return <AccountFormView initial={emptyAccount(user.id, types[0]?.id ?? "")} types={types} basePath="/settings" onSave={saveAccount} onAddType={addAccountType} />;
}
