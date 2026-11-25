import type { Metadata } from "next";
import { TZ_UK, wallTime } from "@chartemis/core";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveControl } from "@/components/settings/account-controls";
import { AccountFormView, ArchivedAccountView } from "@/components/settings/accounts";
import { PropTransactions } from "@/components/settings/prop-transactions";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { FormSkeleton } from "@/components/accounts/skeletons";
import { addAccountType, addPropTransaction, deletePropTransaction, renameAccount, saveAccount, setAccountStatus, updatePropTransaction } from "@/lib/accounts/actions";
import { loadAccount, loadAccountTypes, loadPropTransactions } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "Account · Settings" };

const DESCRIPTION = "Account details and the firm's rules.";

/** Today in the UK, the default date for a new fee or payout. */
const ukToday = () => {
  const w = wallTime(new Date(), TZ_UK);
  return `${w.year}-${String(w.month).padStart(2, "0")}-${String(w.day).padStart(2, "0")}`;
};

/** The frame stays put while the account loads: only the title and the body stream in. */
export default function AccountPage({ params }: PageProps<"/settings/accounts/[account]">) {
  return (
    <SettingsFrame
      active="accounts"
      title={
        <Suspense fallback="Account">
          <AccountTitle params={params} />
        </Suspense>
      }
      description={DESCRIPTION}
      variant="app"
    >
      <Suspense fallback={<FormSkeleton />}>
        <EditAccount params={params} />
      </Suspense>
    </SettingsFrame>
  );
}

async function AccountTitle({ params }: { params: PageProps<"/settings/accounts/[account]">["params"] }) {
  const { account: id } = await params;
  const { data: account } = await loadForUser(`/settings/accounts/${id}`, () => loadAccount(id));
  return account?.name ?? "Account";
}

async function EditAccount({ params }: { params: PageProps<"/settings/accounts/[account]">["params"] }) {
  const { account: id } = await params;
  const {
    data: [account, types, entries],
  } = await loadForUser(`/settings/accounts/${id}`, () => Promise.all([loadAccount(id), loadAccountTypes(), loadPropTransactions(id)]));
  if (!account) notFound();
  const archived = account.status === "archived";
  return (
    <>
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
      <PropTransactions
        entries={entries}
        currency={account.currency}
        readOnly={archived}
        today={ukToday()}
        onAdd={archived ? undefined : addPropTransaction.bind(null, account.id)}
        onUpdate={archived ? undefined : updatePropTransaction}
        onDelete={archived ? undefined : deletePropTransaction}
      />
    </>
  );
}
