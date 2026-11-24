import { Suspense } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { AppDashboard, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { AppShell } from "@/components/shell/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { selectAccounts } from "@/lib/accounts/actions";
import { challengeView } from "@/lib/accounts/challenge";
import { loadSelection } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";

/** The signed-in Dashboard: the Gate D empty Dashboard with a challenge card per selected account. */
export default function HomePage() {
  return (
    <Suspense
      fallback={
        <AppShell active="dashboard" variant="app">
          <Skeleton className="h-64" />
        </AppShell>
      }
    >
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await requireUser("/");
  const { accounts, value, selection } = await loadSelection();
  const now = new Date();
  const currencies = [...new Set(selection.accounts.map((a) => a.currency))];
  const cards = selection.accounts
    .map((account) => ({
      account,
      // Q94, Q96: no trades yet, so today's balance is the base balance and no day has been traded.
      view: challengeView({ account, balance: account.baseBalance, equity: account.baseBalance, dayStartBalance: account.baseBalance, highestBalance: account.baseBalance, tradingDays: 0, now }),
    }))
    .filter((c) => !c.view.empty);
  return (
    <AppDashboard
      account={accounts.length ? <AccountSelector accounts={accounts.map(({ id, name, currency, status }) => ({ id, name, currency, status }))} value={value} onApply={selectAccounts} /> : null}
      viewMode={<ViewModeSwitch currency={selection.currency} currencies={currencies} />}
      mixed={selection.currency === "mixed"}
      currencies={currencies}
      cards={
        cards.length
          ? cards.map(({ account, view }) => (
              <ChallengeCard
                key={account.id}
                name={account.name}
                subtitle={[account.firm || "Personal", account.stage, account.currency, account.status === "archived" ? "Archived" : ""].filter(Boolean).join(" · ")}
                currency={account.currency}
                view={view}
                noTrades
              />
            ))
          : null
      }
      nextStep={<DashboardNextStep activeAccounts={accounts.filter((a) => a.status === "active").length} totalAccounts={accounts.length} accountsPath="/settings/accounts" />}
    />
  );
}
