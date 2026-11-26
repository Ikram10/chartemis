import { notFound } from "next/navigation";
import { AccountFormView } from "@/components/settings/accounts";
import { SettingsShell } from "@/components/settings/settings-shell";
import { ACCOUNTS, LAB_ACCOUNT_TYPES } from "@/lab/settings-data";

export const metadata = { title: "Edit account · Settings" };

export function generateStaticParams() {
  return ACCOUNTS.map((a) => ({ account: a.id }));
}

/** Edit: the full account form, opened from the status view. */
export default async function LabSettingsAccountEdit({ params }: PageProps<"/lab/settings/accounts/[account]/edit">) {
  const { account } = await params;
  const found = ACCOUNTS.find((a) => a.id === account);
  if (!found) notFound();
  return (
    <SettingsShell active="accounts" title={`Edit ${found.name}`} description="Account details and the firm's rules.">
      <AccountFormView initial={found} types={LAB_ACCOUNT_TYPES} />
    </SettingsShell>
  );
}
