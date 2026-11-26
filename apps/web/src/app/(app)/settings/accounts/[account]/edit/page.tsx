import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/accounts/skeletons";
import { AccountFormView } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { addAccountType, saveAccount } from "@/lib/accounts/actions";
import { loadAccount, loadAccountTypes } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "Edit account · Settings" };

/** Edit: the full account form, opened from the status view. */
export default function EditAccountPage({ params }: PageProps<"/settings/accounts/[account]/edit">) {
  return (
    <SettingsFrame
      active="accounts"
      title={
        <Suspense fallback="Edit account">
          <EditTitle params={params} />
        </Suspense>
      }
      description="Account details and the firm's rules."
      variant="app"
    >
      <Suspense fallback={<FormSkeleton />}>
        <EditAccount params={params} />
      </Suspense>
    </SettingsFrame>
  );
}

async function EditTitle({ params }: { params: PageProps<"/settings/accounts/[account]/edit">["params"] }) {
  const { account: id } = await params;
  const { data: account } = await loadForUser(`/settings/accounts/${id}/edit`, () => loadAccount(id));
  return account ? `Edit ${account.name}` : "Edit account";
}

async function EditAccount({ params }: { params: PageProps<"/settings/accounts/[account]/edit">["params"] }) {
  const { account: id } = await params;
  const {
    data: [account, types],
  } = await loadForUser(`/settings/accounts/${id}/edit`, () => Promise.all([loadAccount(id), loadAccountTypes()]));
  if (!account) notFound();
  // An archived account can only be renamed or restored (Q89), on its own page.
  if (account.status === "archived") redirect(`/settings/accounts/${id}`);
  return <AccountFormView key={account.id} initial={account} types={types} basePath="/settings" onSave={saveAccount} onAddType={addAccountType} />;
}
