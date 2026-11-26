import { cache, Suspense } from "react";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { AccountControl, currenciesOf, UnitControl } from "@/components/accounts/header-controls";
import { ChallengeCardSkeleton, DashboardHint, NextStepSkeleton } from "@/components/accounts/skeletons";
import { AppDashboard, ChallengeGrid, DashboardNextStep, MixedNotice } from "@/components/dashboard/app-dashboard";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { TodayCard } from "@/components/dashboard/today-card";
import { challengeView } from "@/lib/accounts/challenge";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";
import { dismissGettingStarted } from "@/lib/onboarding/actions";
import { loadSetupProgress } from "@/lib/onboarding/data";
import { showGettingStarted } from "@/lib/onboarding/steps";
import { loadTradingSettings } from "@/lib/settings/data";

/**
 * The signed-in Dashboard (the Gate D empty Dashboard plus the challenge cards). The frame draws at
 * once; each part that needs data streams in behind a placeholder of its own size. The parts share
 * one sign-in check and one fetch per request.
 */
export default function HomePage() {
  return (
    <AppDashboard
      account={<AccountControl pathname="/" />}
      viewMode={<UnitControl pathname="/" />}
      notice={
        <Suspense fallback={null}>
          <Notice />
        </Suspense>
      }
      gettingStarted={
        <Suspense fallback={null}>
          <Setup />
        </Suspense>
      }
      today={
        <Suspense fallback={<div aria-hidden className="card-surface h-40" />}>
          <Today />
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

async function Notice() {
  const { selection } = await data();
  return selection.currency === "mixed" ? <MixedNotice currencies={currenciesOf(selection.accounts)} /> : null;
}

/** Each selected account's firm limits as of now: one calculation for the Today card and the challenge cards. */
const challengeViews = cache(async () => {
  const [{ selection }, saved] = await Promise.all([data(), loadTradingSettings("/")]);
  const now = new Date();
  // Your Risk per trade, for what can still be lost today in R (D3); null when off.
  const maxRiskPct = saved.settings?.risk.maxRiskPct ?? null;
  return selection.accounts
    .map((account) => ({
      account,
      // Q94, Q96: no trades yet, so today's balance is the base balance and no day has been traded.
      view: challengeView({ account, balance: account.baseBalance, equity: account.baseBalance, dayStartBalance: account.baseBalance, highestBalance: account.baseBalance, tradingDays: 0, now, maxRiskPct }),
    }))
    .filter((c) => !c.view.empty);
});

async function Setup() {
  const progress = await loadSetupProgress("/");
  return progress && showGettingStarted(progress.steps, progress.dismissed) ? <GettingStarted steps={progress.steps} setupHref="/models" onDismiss={dismissGettingStarted} /> : null;
}

async function Today() {
  const [saved, views] = await Promise.all([loadTradingSettings("/"), challengeViews()]);
  return (
    <TodayCard
      settings={saved.settings}
      accounts={views.map(({ account, view }) => ({ id: account.id, name: account.name, currency: account.currency, active: account.status === "active", view }))}
      links={{ accounts: "/settings/accounts" }}
    />
  );
}

async function Cards() {
  const [{ selection }, saved, types, cards] = await Promise.all([data(), loadTradingSettings("/"), loadForUser("/", loadAccountTypes).then((r) => r.data), challengeViews()]);
  const typeName = (id: string) => types.find((t) => t.id === id)?.name;
  const hint = <DashboardHint cards={cards.length} accounts={selection.accounts.length > 0} />;
  if (!cards.length) return hint;
  return (
    <ChallengeGrid>
      {hint}
      {cards.map(({ account, view }) => (
        <ChallengeCard
          key={account.id}
          name={account.name}
          // As on the account page: firm · type · currency (Stage left the form in 3R-ii-b).
          subtitle={[account.firm, typeName(account.typeId), account.currency, account.status === "archived" ? "Archived" : ""].filter(Boolean).join(" · ")}
          href={`/settings/accounts/${account.id}`}
          riskHref="/settings/risk"
          riskNotSet={saved.settings === null}
          currency={account.currency}
          view={view}
          noTrades
          hideToday
        />
      ))}
    </ChallengeGrid>
  );
}

async function NextStep() {
  const [{ accounts }, progress] = await Promise.all([data(), loadSetupProgress("/")]);
  return (
    <DashboardNextStep
      activeAccounts={accounts.filter((a) => a.status === "active").length}
      totalAccounts={accounts.length}
      accountsPath="/settings/accounts"
      guided={progress ? showGettingStarted(progress.steps, progress.dismissed) : false}
    />
  );
}
