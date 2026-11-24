import { Suspense } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { HomeHeader, HomeNextStep } from "@/components/home-next-step";
import { AppShell } from "@/components/shell/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { selectAccounts } from "@/lib/accounts/actions";
import { challengeView } from "@/lib/accounts/challenge";
import { loadSelection } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";

/** The signed-in Dashboard: the account selector, a challenge card per selected account, and the next step. */
export default function HomePage() {
  return (
    <AppShell active="dashboard" variant="app">
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Dashboard />
      </Suspense>
    </AppShell>
  );
}

async function Dashboard() {
  await requireUser("/");
  const { accounts, value, selection } = await loadSelection();
  const now = new Date();
  const cards = selection.accounts
    .map((account) => ({
      account,
      // Q94, Q96: no trades yet, so today's balance is the base balance and no day has been traded.
      view: challengeView({ account, balance: account.baseBalance, equity: account.baseBalance, dayStartBalance: account.baseBalance, highestBalance: account.baseBalance, tradingDays: 0, now }),
    }))
    .filter((c) => !c.view.empty);
  return (
    <div className="flex flex-col gap-6">
      <HomeHeader
        mixed={selection.currency === "mixed"}
        currencies={[...new Set(selection.accounts.map((a) => a.currency))]}
        controls={
          accounts.length ? (
            <>
              <AccountSelector accounts={accounts.map(({ id, name, currency, status }) => ({ id, name, currency, status }))} value={value} onApply={selectAccounts} />
              <ViewModeSwitch currency={selection.currency} currencies={[...new Set(selection.accounts.map((a) => a.currency))]} />
            </>
          ) : null
        }
      />
      {cards.length ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {cards.map(({ account, view }) => (
            <ChallengeCard
              key={account.id}
              name={account.name}
              subtitle={[account.firm || "Personal", account.stage, account.currency, account.status === "archived" ? "Archived" : ""].filter(Boolean).join(" · ")}
              currency={account.currency}
              view={view}
              noTrades
            />
          ))}
        </div>
      ) : null}
      <section aria-label="Getting started" className="card-surface">
        <HomeNextStep activeAccounts={accounts.filter((a) => a.status === "active").length} totalAccounts={accounts.length} />
      </section>
    </div>
  );
}
