import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AccountTypes, ArchiveControl } from "@/components/settings/account-controls";
import { AccountsList, PersonalRules } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { ACCOUNTS, currentBalance, FTMO_ACCOUNT, LAB_ACCOUNT_TYPES, PERSONAL_RULES } from "@/lab/settings-data";

/** A failed first attempt, archived, so the archived row can be seen. */
const ARCHIVED = { ...FTMO_ACCOUNT, id: "ftmo-100k-first", name: "FTMO 100k · First attempt", status: "archived" as const };
const LIST = [...ACCOUNTS, ARCHIVED];

/** The real Accounts page's controls on fixture data, so they can be reviewed without signing in. */
export default function LabAppShellAccounts() {
  const rows = LIST.map((account) => ({ account, typeName: account.typeId, balance: currentBalance(account) }));
  const rowActions = Object.fromEntries(LIST.map((a) => [a.id, <ArchiveControl key={a.id} id={a.id} name={a.name} status={a.status} />]));
  return (
    <SettingsFrame active="accounts" title="Accounts" description="Your trading accounts and each firm's rules." wide variant="app" now={LAB_NOW}>
      <AccountsList rows={rows} rowActions={rowActions} withPersonalRules={false}>
        <AccountTypes types={LAB_ACCOUNT_TYPES} />
      </AccountsList>
      {/* The real card on the lab's London/NY FX risk rules. */}
      <PersonalRules rules={PERSONAL_RULES} riskHref="/lab/settings/risk" />
    </SettingsFrame>
  );
}
