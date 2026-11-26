import { notFound } from "next/navigation";
import { PropTransactions } from "@/components/settings/prop-transactions";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabAccountStatus } from "@/lab/accounts-flow-lab";
import { FTMO_CHALLENGE } from "@/lab/challenge-data";
import { ACCOUNTS, LAB_ACCOUNT_TYPES, LAB_PROP_TRANSACTIONS } from "@/lab/settings-data";

export const metadata = { title: "Account · Settings" };

export function generateStaticParams() {
  return ACCOUNTS.map((a) => ({ account: a.id }));
}

/** The account page opens on its status (3R-ii-b): the fixture account after the fixture month. */
export default async function LabSettingsAccount({ params }: PageProps<"/lab/settings/accounts/[account]">) {
  const { account } = await params;
  const found = ACCOUNTS.find((a) => a.id === account);
  if (!found) notFound();
  return (
    <SettingsShell active="accounts" title={found.name} description="Where the account stands, and the firm's rules." wide>
      <LabAccountStatus
        account={found}
        subtitle={[found.firm, LAB_ACCOUNT_TYPES.find((t) => t.id === found.typeId)?.name, found.currency].filter(Boolean).join(" · ")}
        // The fixture month is this account's; any other lab account would need its own sample.
        view={FTMO_CHALLENGE}
      />
      <PropTransactions entries={LAB_PROP_TRANSACTIONS} currency={found.currency} sample today="2026-11-19" />
    </SettingsShell>
  );
}
