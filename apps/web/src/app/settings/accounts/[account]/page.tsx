import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveControl } from "@/components/settings/account-controls";
import { AccountFormView, ArchivedAccountView } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { Skeleton } from "@/components/ui/skeleton";
import { addAccountType, renameAccount, saveAccount, setAccountStatus } from "@/lib/accounts/actions";
import { loadAccount, loadAccountTypes } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";

const DESCRIPTION = "Account details and the firm's rules.";

export default function AccountPage({ params }: PageProps<"/settings/accounts/[account]">) {
  return (
    <Suspense
      fallback={
        <SettingsFrame active="accounts" title="Account" description={DESCRIPTION} variant="app">
          <Skeleton className="h-96" />
        </SettingsFrame>
      }
    >
      <EditAccount params={params} />
    </Suspense>
  );
}

async function EditAccount({ params }: { params: PageProps<"/settings/accounts/[account]">["params"] }) {
  const { account: id } = await params;
  await requireUser(`/settings/accounts/${id}`);
  const [account, types] = await Promise.all([loadAccount(id), loadAccountTypes()]);
  if (!account) notFound();
  return (
    <SettingsFrame active="accounts" title={account.name} description={DESCRIPTION} variant="app">
      {account.status === "archived" ? (
        <ArchivedAccountView
          key={account.id}
          account={account}
          typeName={types.find((t) => t.id === account.typeId)?.name ?? ""}
          basePath="/settings"
          onRename={renameAccount}
          restore={<ArchiveControl id={account.id} name={account.name} status={account.status} onSetStatus={setAccountStatus} />}
        />
      ) : (
        <AccountFormView key={account.id} initial={account} types={types} basePath="/settings" onSave={saveAccount} onAddType={addAccountType} />
      )}
    </SettingsFrame>
  );
}
