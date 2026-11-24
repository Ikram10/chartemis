import { notFound } from "next/navigation";
import { AccountFormView } from "@/components/settings/accounts";
import { SettingsShell } from "@/components/settings/settings-shell";
import { ACCOUNTS, LAB_ACCOUNT_TYPES } from "@/lab/settings-data";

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
    </SettingsShell>
  );
}
