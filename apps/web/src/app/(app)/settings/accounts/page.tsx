import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountTypes, ArchiveControl } from "@/components/settings/account-controls";
import { ChipsCardSkeleton, TableCardSkeleton } from "@/components/accounts/skeletons";
import { AccountsList, PersonalRules } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { addAccountType, renameAccountType, setAccountStatus } from "@/lib/accounts/actions";
import { loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";
import { personalRules } from "@/lib/accounts/model";
import { accountStandings } from "@/lib/dashboard/views";
import { loadTradingSettings } from "@/lib/settings/data";

export const metadata: Metadata = { title: "Accounts · Settings" };

export default function AccountsPage() {
  return (
    <SettingsFrame active="accounts" title="Accounts" description="Your trading accounts and each firm's rules." wide variant="app">
      <Suspense
        fallback={
          <>
            <TableCardSkeleton />
            <ChipsCardSkeleton />
          </>
        }
      >
        <Accounts />
      </Suspense>
      <Suspense fallback={<ChipsCardSkeleton />}>
        <YourRules />
      </Suspense>
    </SettingsFrame>
  );
}

async function Accounts() {
  const {
    data: [types, accounts],
  } = await loadForUser("/settings/accounts", () => Promise.all([loadAccountTypes(), loadAccounts()]));
  const standings = await accountStandings("/settings/accounts", accounts);
  const balanceOf = new Map(standings?.map((s) => [s.account.id, s.view.balance]));
  const typeName = new Map(types.map((t) => [t.id, t.name]));
  const rows = accounts.map((account) => ({
    account,
    typeName: typeName.get(account.typeId) ?? "",
    // A backtest account has no balance of its own: each session runs from its base balance (Q190).
    balance: standings ? (balanceOf.get(account.id) ?? account.baseBalance) : null,
  }));
  const rowActions = Object.fromEntries(accounts.map((a) => [a.id, <ArchiveControl key={a.id} id={a.id} name={a.name} status={a.status} onSetStatus={setAccountStatus} />]));
  return (
    <AccountsList rows={rows} basePath="/settings" rowActions={rowActions} withPersonalRules={false}>
      <AccountTypes types={types} onAdd={addAccountType} onRename={renameAccountType} />
    </AccountsList>
  );
}

/** Your own risk rules from Settings → Risk (3R-ii-a-3); empty until you save some. */
async function YourRules() {
  const saved = await loadTradingSettings("/settings/accounts");
  return <PersonalRules rules={saved.settings ? personalRules(saved.settings.risk) : []} riskHref="/settings/risk" />;
}
