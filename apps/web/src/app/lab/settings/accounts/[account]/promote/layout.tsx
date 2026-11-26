import type { ReactNode } from "react";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabPromoteProvider } from "@/lab/accounts-flow-lab";
import { ACCOUNTS } from "@/lab/settings-data";

export function generateStaticParams() {
  return ACCOUNTS.map((a) => ({ account: a.id }));
}

/** Promote (D2): the next stage, prefilled from the account. Create also archives the old account. */
export default async function LabPromoteLayout({ params, children }: { params: Promise<{ account: string }>; children: ReactNode }) {
  const { account } = await params;
  return (
    <SettingsShell active="accounts" hideViewMode wide title="Promote account" description="The next stage, prefilled from this account. Check it, then create it.">
      <LabPromoteProvider accountId={account}>{children}</LabPromoteProvider>
    </SettingsShell>
  );
}
