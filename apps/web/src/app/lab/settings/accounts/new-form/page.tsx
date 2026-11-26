import { AccountFormView } from "@/components/settings/accounts";
import { SettingsShell } from "@/components/settings/settings-shell";
import { EMPTY_ACCOUNT, LAB_ACCOUNT_TYPES } from "@/lab/settings-data";

export const metadata = { title: "Add account (current form) · Settings" };

/**
 * The real app's Add account as it is until 3R-ii-b-3: the full form for a new account. Kept so its
 * checks stay tested; it goes when the three-step flow replaces the real page.
 */
export default function LabSettingsNewAccountForm() {
  return (
    <SettingsShell active="accounts" hideViewMode title="Add account" description="Any prop firm, broker or personal account, with the firm's own rules.">
      <AccountFormView initial={EMPTY_ACCOUNT} types={LAB_ACCOUNT_TYPES} />
    </SettingsShell>
  );
}
