import { notFound } from "next/navigation";
import { AccountFormView } from "@/components/settings/accounts";
import { PropTransactions } from "@/components/settings/prop-transactions";
import { SettingsShell } from "@/components/settings/settings-shell";
import { ACCOUNTS, LAB_ACCOUNT_TYPES, LAB_PROP_TRANSACTIONS } from "@/lab/settings-data";

export function generateStaticParams() {
  return ACCOUNTS.map((a) => ({ account: a.id }));
}

export default async function LabSettingsAccount({ params }: PageProps<"/lab/settings/accounts/[account]">) {
  const { account } = await params;
  const found = ACCOUNTS.find((a) => a.id === account);
  if (!found) notFound();
  return (
    <SettingsShell active="accounts" title={found.name} description="Account details and the firm's rules.">
      <AccountFormView initial={found} types={LAB_ACCOUNT_TYPES} />
      <PropTransactions entries={LAB_PROP_TRANSACTIONS} currency={found.currency} sample today="2026-11-19" />
    </SettingsShell>
  );
}
