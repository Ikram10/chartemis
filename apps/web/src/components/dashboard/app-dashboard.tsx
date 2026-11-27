"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import type { SessionNow } from "@/components/shell/session-indicator";
import { PageHeader } from "@/components/shell/page-header";
import { InfoTip } from "@/components/info-tip";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { mixedReason } from "@/lib/accounts/selection";
import type { Currency } from "@/lib/accounts/model";

const KPIS = ["Net result", "Trade win %", "Profit factor", "Day win %", "Avg win / avg loss"] as const;

/** "—" with words for screen readers: an empty figure is not a zero result. */
function NoData() {
  return (
    <span className="tabular-nums text-muted-foreground">
      —<span className="sr-only"> no data yet</span>
    </span>
  );
}

/** The KPI row before any trade: every figure "—", never 0. */
export function EmptyKpis() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {KPIS.map((k) => (
        <section key={k} aria-label={k} className="card-surface flex flex-col gap-2 p-5">
          <p className="type-label text-muted-foreground">{k}</p>
          <p className="type-kpi">
            <NoData />
          </p>
        </section>
      ))}
    </div>
  );
}

/**
 * A part of the Dashboard whose trades couldn't be read: one plain line, never figures that might
 * be wrong (a card on the base balance would show a hit limit as clear).
 */
export function FiguresUnavailable({ label = "Figures", what = "Your figures" }: { label?: string; what?: string }) {
  return (
    <section aria-label={label} className="card-surface p-5">
      <p className="type-body text-muted-foreground">{what} couldn&apos;t be read just now. Reload the page to try again.</p>
    </section>
  );
}

/**
 * The next step under the KPI row: one plain message (Q20, Q92: no slogan on an empty state).
 * While Getting started shows, it carries the setup steps, so this only says the dashboard waits
 * for trades; adding and importing trades come with Phase 4, so no button is shown for them.
 */
export function DashboardNextStep({
  activeAccounts,
  totalAccounts,
  accountsPath,
  guided = false,
  hasTrades = false,
}: {
  activeAccounts: number;
  totalAccounts: number;
  accountsPath: string;
  /** Getting started is on the page and leads. */
  guided?: boolean;
  /** Trades are in: the dashboard has filled in, so there is no next step to show. */
  hasTrades?: boolean;
}) {
  if (hasTrades) return null;
  if (totalAccounts === 0 && !guided) {
    return (
      <EmptyState
        title="Add your first account"
        description="Set its balance and your firm's limits. The dashboard fills in from your first trade."
        action={
          <Link href={`${accountsPath}/add` as Route} className={buttonVariants()}>
            Add account
          </Link>
        }
      />
    );
  }
  if (totalAccounts > 0 && activeAccounts === 0) {
    return (
      <EmptyState
        title="No active accounts"
        description="Your accounts are archived. Restore one, or add a new one."
        action={
          <Link href={accountsPath as Route} className={buttonVariants({ variant: "outline" })}>
            View accounts
          </Link>
        }
      />
    );
  }
  return <EmptyState title="No trades yet" description="The dashboard fills in from your first trade." />;
}

/**
 * The signed-in Dashboard before any trade, grown from the Gate D empty Dashboard
 * (`/lab/empty/dashboard`, kept as the lab's history): Getting started and the Today card on top
 * (3R-iv) and the challenge cards under the KPI row. The live version is `/lab/app-shell/*`. What needs trades (Filters, date range, Import, Add trade) isn't shown
 * until it works: no "Soon" (ux-review U1).
 */
export function AppDashboard({
  now,
  account,
  viewMode,
  notice,
  gettingStarted,
  today,
  cards,
  kpis,
  dateRange = "This month",
  nextStep,
}: {
  /** The lab's fixed clock; the real page uses the live UK time. */
  now?: SessionNow;
  account: ReactNode;
  viewMode: ReactNode;
  /** A line under the header, such as the mixed-currency note. */
  notice?: ReactNode;
  /** The setup steps, while any is left and the card isn't dismissed. */
  gettingStarted?: ReactNode;
  /** The Today card, when there is something real to show. */
  today?: ReactNode;
  /** The challenge cards, already in a `ChallengeGrid`. */
  cards?: ReactNode;
  /** The KPI row on real trades; without it, the "—" row before any trade. */
  kpis?: ReactNode;
  /** The period the figures cover, shown in the header. */
  dateRange?: string;
  nextStep: ReactNode;
}) {
  return (
    <AppShell active="dashboard" variant="app" now={now}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Dashboard" soon dateRange={dateRange} account={account} viewMode={viewMode} actions={notice} />
        {gettingStarted}
        {today}
        {kpis ?? <EmptyKpis />}
        {cards}
        <section aria-label="Next step" className="card-surface empty:hidden">
          {nextStep}
        </section>
      </div>
    </AppShell>
  );
}

/** Q93: why the money view is off when the selected accounts use different currencies. */
export function MixedNotice({ currencies }: { currencies: readonly Currency[] }) {
  return (
    <p className="type-label flex items-center gap-1.5 text-muted-foreground">
      Money view is off: {mixedReason(currencies)}.
      <InfoTip label="Why is the money view off?" text="Money is shown per account and never added together across currencies. R and pips still work." />
    </p>
  );
}

/** The challenge cards' grid. */
export function ChallengeGrid({ children }: { children: ReactNode }) {
  // As many cards across as fit, so an ultrawide screen shows three or four, not two stretched ones.
  return <div className="grid grid-cols-1 gap-6 md:grid-cols-[repeat(auto-fill,minmax(26rem,1fr))]">{children}</div>;
}
