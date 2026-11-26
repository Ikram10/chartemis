import { Suspense } from "react";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { AccountControl, currenciesOf, UnitControl } from "@/components/accounts/header-controls";
import { ChallengeCardSkeleton, DashboardHint, NextStepSkeleton } from "@/components/accounts/skeletons";
import { AppDashboard, ChallengeGrid, DashboardNextStep, MixedNotice } from "@/components/dashboard/app-dashboard";
import { challengeView } from "@/lib/accounts/challenge";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";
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

async function Cards() {
  const [{ selection }, saved, types] = await Promise.all([data(), loadTradingSettings("/"), loadForUser("/", loadAccountTypes).then((r) => r.data)]);
  const typeName = (id: string) => types.find((t) => t.id === id)?.name;
  const now = new Date();
  // Your Risk per trade, for what can still be lost today in R (D3); null when off.
  const maxRiskPct = saved.settings?.risk.maxRiskPct ?? null;
  const cards = selection.accounts
    .map((account) => ({
      account,
      // Q94, Q96: no trades yet, so today's balance is the base balance and no day has been traded.
      view: challengeView({ account, balance: account.baseBalance, equity: account.baseBalance, dayStartBalance: account.baseBalance, highestBalance: account.baseBalance, tradingDays: 0, now, maxRiskPct }),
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
          // As on the account page: firm · type · currency (Stage left the form in 3R-ii-b).
          subtitle={[account.firm, typeName(account.typeId), account.currency, account.status === "archived" ? "Archived" : ""].filter(Boolean).join(" · ")}
          href={`/settings/accounts/${account.id}`}
          riskHref="/settings/risk"
          riskNotSet={saved.settings === null}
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
