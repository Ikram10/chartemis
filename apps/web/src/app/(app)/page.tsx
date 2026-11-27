import { unstable_rethrow } from "next/navigation";
import { cache, Suspense } from "react";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { AccountControl, currenciesOf, UnitControl } from "@/components/accounts/header-controls";
import { ChallengeCardSkeleton, DashboardHint, NextStepSkeleton } from "@/components/accounts/skeletons";
import { AppDashboard, ChallengeGrid, DashboardNextStep, EmptyKpis, FiguresUnavailable, MixedNotice } from "@/components/dashboard/app-dashboard";
import { LiveKpis } from "@/components/dashboard/live-kpis";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { TodayCard } from "@/components/dashboard/today-card";
import { challengeView } from "@/lib/accounts/challenge";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";
import { dismissGettingStarted } from "@/lib/onboarding/actions";
import { loadSetupProgress } from "@/lib/onboarding/data";
import { showGettingStarted } from "@/lib/onboarding/steps";
import { loadTradingSettings } from "@/lib/settings/data";
import { countToGrade } from "@/lib/grading/count";
import { kpiFigures } from "@/lib/trades/kpis";
import { loadAccountTrades } from "@/lib/trades/ledger";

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
          <Today place="top" />
        </Suspense>
      }
      todayBelow={
        <Suspense fallback={null}>
          <Today place="below" />
        </Suspense>
      }
      period="All time"
      kpis={
        <Suspense fallback={<EmptyKpis />}>
          <Kpis />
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

/** The selected accounts' ledgers and closed live trades (Q81, Q86). None before settings are saved: no trade can exist yet. */
const accountTrades = cache(async () => {
  const [{ selection }, saved] = await Promise.all([data(), loadTradingSettings("/")]);
  const now = new Date();
  // A failed read must not take the whole Dashboard down: the cards fall back to the base balance
  // and the KPI row says the figures couldn't be read.
  let trades: Awaited<ReturnType<typeof loadAccountTrades>> = new Map();
  let failed = false;
  if (saved.settings) {
    try {
      trades = await loadAccountTrades(selection.accounts, saved.settings.timeZone, now);
    } catch (e) {
      unstable_rethrow(e);
      failed = true;
    }
  }
  return { selection, saved, now, trades, failed };
});

/** Each selected account's firm limits as of now: one calculation for the Today card and the challenge cards. */
const challengeViews = cache(async () => {
  const { selection, saved, now, trades, failed } = await accountTrades();
  if (failed) return null;
  // Your Risk per trade, for what can still be lost today in R (D3); null when off.
  const maxRiskPct = saved.settings?.risk.maxRiskPct ?? null;
  return selection.accounts
    .map((account) => {
      const ledger = trades.get(account.id)?.ledger;
      // Q94, Q96: before any trade the account is measured from its base balance. Equity is the
      // realised balance until open positions are tracked (no price data in Phase 4).
      const view = ledger
        ? challengeView({ account, balance: ledger.balance, equity: ledger.balance, dayStartBalance: ledger.dayStartBalance, highestBalance: ledger.peak, tradingDays: ledger.tradingDays, now, maxRiskPct })
        : challengeView({ account, balance: account.baseBalance, equity: account.baseBalance, dayStartBalance: account.baseBalance, highestBalance: account.baseBalance, tradingDays: 0, now, maxRiskPct });
      return { account, view, noTrades: !ledger || ledger.trades === 0 };
    })
    .filter((c) => !c.view.empty);
});

async function Kpis() {
  const { selection, trades, failed } = await accountTrades();
  if (failed) return <FiguresUnavailable />;
  const accounts = selection.accounts.map((a) => ({ currency: a.currency, breakevenR: a.breakevenR, startBalance: a.baseBalance, trades: trades.get(a.id)?.trades ?? [] }));
  if (!accounts.some((a) => a.trades.length)) return <EmptyKpis />;
  return <LiveKpis k={kpiFigures(accounts)} />;
}

async function Setup() {
  const progress = await loadSetupProgress("/");
  return progress && showGettingStarted(progress.steps, progress.dismissed) ? <GettingStarted steps={progress.steps} setupHref="/models" onDismiss={dismissGettingStarted} /> : null;
}

/**
 * The Today card leads the page before the first trade (3R-iv); once trades are in, the KPI row
 * leads and the card follows it (design-direction §2.2). Both slots share one fetch.
 */
async function Today({ place }: { place: "top" | "below" }) {
  // Trades waiting to be graded on the selected accounts (4C-ii), read alongside; optional, so a failed count shows nothing.
  const [saved, views, { trades }, waiting] = await Promise.all([
    loadTradingSettings("/"),
    challengeViews(),
    accountTrades(),
    data().then(({ selection }) => countToGrade(selection.accounts.map((a) => a.id))),
  ]);
  const hasTrades = [...trades.values()].some((t) => t.trades.length > 0);
  if (hasTrades !== (place === "below")) return null;
  if (!views) return <FiguresUnavailable label="Today" what="What your accounts can still lose today" />;
  return (
    <TodayCard
      settings={saved.settings}
      accounts={views.map(({ account, view }) => ({ id: account.id, name: account.name, currency: account.currency, active: account.status === "active", view }))}
      links={{ accounts: "/settings/accounts" }}
      toGrade={waiting ? { count: waiting, href: "/grade" } : null}
    />
  );
}

async function Cards() {
  const [{ selection }, saved, types, cards] = await Promise.all([data(), loadTradingSettings("/"), loadForUser("/", loadAccountTypes).then((r) => r.data), challengeViews()]);
  if (!cards) return <FiguresUnavailable label="Challenge" what="Your accounts' balances and limits" />;
  const typeName = (id: string) => types.find((t) => t.id === id)?.name;
  const hint = <DashboardHint cards={cards.length} accounts={selection.accounts.length > 0} />;
  if (!cards.length) return hint;
  return (
    <ChallengeGrid>
      {hint}
      {cards.map(({ account, view, noTrades }) => (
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
          noTrades={noTrades}
          hideToday
        />
      ))}
    </ChallengeGrid>
  );
}

async function NextStep() {
  const [{ accounts }, progress, { trades }] = await Promise.all([data(), loadSetupProgress("/"), accountTrades()]);
  return (
    <DashboardNextStep
      activeAccounts={accounts.filter((a) => a.status === "active").length}
      totalAccounts={accounts.length}
      accountsPath="/settings/accounts"
      guided={progress ? showGettingStarted(progress.steps, progress.dismissed) : false}
      hasTrades={[...trades.values()].some((t) => t.trades.length > 0)}
    />
  );
}
