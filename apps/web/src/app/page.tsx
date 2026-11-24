import { Suspense } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { ChallengeCardSkeleton, DashboardHint, NextStepSkeleton, SelectorSkeleton } from "@/components/accounts/skeletons";
import { AppDashboard, ChallengeGrid, DashboardNextStep, MixedNotice } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { selectAccounts } from "@/lib/accounts/actions";
import { challengeView } from "@/lib/accounts/challenge";
import { loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";

/**
 * The signed-in Dashboard (the Gate D empty Dashboard plus the challenge cards). The frame draws at
 * once; each part that needs data streams in behind a placeholder of its own size. The parts share
 * one sign-in check and one fetch per request.
 */
export default function HomePage() {
  return (
    <AppDashboard
      account={
        <Suspense fallback={<SelectorSkeleton />}>
          <Selector />
        </Suspense>
      }
      viewMode={
        <Suspense fallback={<ViewModeSwitch />}>
          <UnitSwitch />
        </Suspense>
      }
      notice={
        <Suspense fallback={null}>
          <Notice />
        </Suspense>
      }
      cards={
        <Suspense fallback={<ChallengeCardSkeleton />}>
          <Cards />
        </Suspense>
      }
      nextStep={
        <Suspense fallback={<NextStepSkeleton />}>
          <NextStep />
        </Suspense>
      }
    />
  );
}

const data = async () => (await loadForUser("/", loadSelection)).data;

async function Selector() {
  const { accounts, value } = await data();
  if (!accounts.length) return null;
  return <AccountSelector accounts={accounts.map(({ id, name, currency, status }) => ({ id, name, currency, status }))} value={value} onApply={selectAccounts} />;
}

const currenciesOf = (accounts: readonly { currency: string }[]) => [...new Set(accounts.map((a) => a.currency))] as ("USD" | "GBP" | "EUR")[];

async function UnitSwitch() {
  const { selection } = await data();
  return <ViewModeSwitch currency={selection.currency} currencies={currenciesOf(selection.accounts)} />;
}

async function Notice() {
  const { selection } = await data();
  return selection.currency === "mixed" ? <MixedNotice currencies={currenciesOf(selection.accounts)} /> : null;
}

async function Cards() {
  const { selection } = await data();
  const now = new Date();
  const cards = selection.accounts
    .map((account) => ({
      account,
      // Q94, Q96: no trades yet, so today's balance is the base balance and no day has been traded.
      view: challengeView({ account, balance: account.baseBalance, equity: account.baseBalance, dayStartBalance: account.baseBalance, highestBalance: account.baseBalance, tradingDays: 0, now }),
    }))
    .filter((c) => !c.view.empty);
  const hint = <DashboardHint cards={cards.length} accounts={selection.accounts.length > 0} />;
  if (!cards.length) return hint;
  return (
    <ChallengeGrid>
      {hint}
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
    </ChallengeGrid>
  );
}

async function NextStep() {
  const { accounts } = await data();
  return <DashboardNextStep activeAccounts={accounts.filter((a) => a.status === "active").length} totalAccounts={accounts.length} accountsPath="/settings/accounts" />;
}
