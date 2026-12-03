import type { Metadata } from "next";
import { isBacktestType } from "@/lib/backtest/input";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppAccountStatus } from "@/components/accounts/add-flow/app-flow";
import { todayIn } from "@/components/accounts/add-flow/app-loader";
import { typeCategory } from "@/lib/accounts/blueprint-form";
import { challengeView } from "@/lib/accounts/challenge";
import { loadTradingSettings } from "@/lib/settings/data";
import { ArchiveControl } from "@/components/settings/account-controls";
import { ArchivedAccountView } from "@/components/settings/accounts";
import { PropTransactions } from "@/components/settings/prop-transactions";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { FormSkeleton } from "@/components/accounts/skeletons";
import { addPropTransaction, deletePropTransaction, renameAccount, setAccountStatus, updatePropTransaction } from "@/lib/accounts/actions";
import { loadAccount, loadAccountTypes, loadBlueprints, loadPropTransactions } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";

/** The tab and the route announcer say which account opened. */
export async function generateMetadata({ params }: PageProps<"/settings/accounts/[account]">): Promise<Metadata> {
  const { account: id } = await params;
  const { data: account } = await loadForUser(`/settings/accounts/${id}`, () => loadAccount(id));
  return { title: `${account?.name ?? "Account"} · Settings` };
}

const DESCRIPTION = "Where the account stands, and the firm's rules.";

/** The frame stays put while the account loads: only the title and the body stream in. */
export default function AccountPage({ params, searchParams }: PageProps<"/settings/accounts/[account]">) {
  return (
    <SettingsFrame
      active="accounts"
      wide
      title={
        <Suspense fallback="Account">
          <AccountTitle params={params} />
        </Suspense>
      }
      description={DESCRIPTION}
      variant="app"
    >
      <Suspense fallback={<FormSkeleton />}>
        <AccountBody params={params} searchParams={searchParams} />
      </Suspense>
    </SettingsFrame>
  );
}

async function AccountTitle({ params }: { params: PageProps<"/settings/accounts/[account]">["params"] }) {
  const { account: id } = await params;
  const { data: account } = await loadForUser(`/settings/accounts/${id}`, () => loadAccount(id));
  return account?.name ?? "Account";
}

/** The account opens on its status (3R-ii-b): what can still be lost today, the rules as sentences, Edit, Save as blueprint, Promote. */
async function AccountBody({ params, searchParams }: { params: PageProps<"/settings/accounts/[account]">["params"]; searchParams: PageProps<"/settings/accounts/[account]">["searchParams"] }) {
  const [{ account: id }, query] = await Promise.all([params, searchParams]);
  const path = `/settings/accounts/${id}`;
  const promotedFrom = typeof query.promoted === "string" ? query.promoted : null;
  const {
    data: [account, types, entries, blueprints, saved, previous],
  } = await loadForUser(path, () =>
    Promise.all([loadAccount(id), loadAccountTypes(), loadPropTransactions(id), loadBlueprints(), loadTradingSettings(path), promotedFrom ? loadAccount(promotedFrom) : Promise.resolve(null)]),
  );
  if (!account) notFound();
  const archived = account.status === "archived";
  const type = types.find((t) => t.id === account.typeId);
  // Arriving from Add account or Promote: say what happened (UX review).
  const notice =
    previous && previous.status === "archived" ? `${account.name} created; ${previous.name} archived.` : query.created === "1" ? `${account.name} created.` : undefined;
  // Q94, Q96: no trades yet, so today's balance is the base balance and no day has been traded.
  const base = account.baseBalance;
  const challenge = challengeView({ account, balance: base, equity: base, dayStartBalance: base, highestBalance: base, tradingDays: 0, now: new Date(), maxRiskPct: saved.settings?.risk.maxRiskPct ?? null });
  // Q182: firm rules don't apply to a backtest account, so it shows no challenge card.
  const view = type && isBacktestType(type) ? { ...challenge, empty: true } : challenge;
  return (
    <>
      {archived ? (
        <ArchivedAccountView
          key={account.id}
          account={account}
          typeName={type?.name ?? ""}
          basePath="/settings"
          onRename={renameAccount}
          restore={<ArchiveControl id={account.id} name={account.name} status={account.status} onSetStatus={setAccountStatus} />}
        />
      ) : (
        <AppAccountStatus
          account={account}
          subtitle={[account.firm, type?.name, account.currency].filter(Boolean).join(" · ")}
          view={view}
          canPromote={!!type && ["prop_challenge", "prop_funded"].includes(typeCategory(type))}
          blueprintNames={blueprints.map((b) => b.name)}
          notice={notice}
          riskNotSet={saved.settings === null}
        />
      )}
      <PropTransactions
        entries={entries}
        currency={account.currency}
        readOnly={archived}
        // In your own time zone (Settings → Sessions & windows), else UTC until it is saved.
        today={todayIn(saved.settings?.timeZone ?? "UTC", new Date())}
        onAdd={archived ? undefined : addPropTransaction.bind(null, account.id)}
        onUpdate={archived ? undefined : updatePropTransaction}
        onDelete={archived ? undefined : deletePropTransaction}
      />
    </>
  );
}
