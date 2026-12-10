import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AccountTypes } from "@/components/settings/account-controls";
import { AccountsList, PersonalRules } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { SessionSettingsProvider } from "@/components/shell/session-settings";
import { StreakProvider } from "@/components/shell/streak-indicator";
import { LAB_ACCOUNT_TYPES } from "@/lab/settings-data";

/** The real Accounts page for a new user: no accounts and no risk rules saved yet (no session moon either). */
export default function LabAppShellAccountsNewUser() {
  return (
    <SessionSettingsProvider settings={null}>
      <StreakProvider streak={null}>
      <SettingsFrame active="accounts" title="Accounts" description="Your trading accounts and each firm's rules." wide variant="app" now={LAB_NOW}>
        <AccountsList rows={[]} withPersonalRules={false}>
          <AccountTypes types={LAB_ACCOUNT_TYPES} />
        </AccountsList>
        <PersonalRules rules={[]} riskHref="/lab/settings/risk" />
      </SettingsFrame>
    </StreakProvider>
    </SessionSettingsProvider>
  );
}
