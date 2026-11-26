"use client";

import { FileUp } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BowGlyph } from "@/components/glyphs/glyphs";
import { AppShell } from "@/components/shell/app-shell";
import type { SessionNow } from "@/components/shell/session-indicator";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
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

function Soon() {
  return (
    <>
      <span aria-hidden className="type-micro ml-1 font-normal">
        Soon
      </span>
      <span className="sr-only">(coming soon)</span>
    </>
  );
}

/** The next step under the KPI row: one plain action (Q20, Q92: no slogan on an empty state). */
export function DashboardNextStep({ activeAccounts, totalAccounts, accountsPath }: { activeAccounts: number; totalAccounts: number; accountsPath: string }) {
  if (totalAccounts === 0) {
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
  if (activeAccounts === 0) {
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
  // The approved Gate D empty Dashboard, with Import shown but not yet available.
  return (
    <EmptyState
      title="No trades yet"
      description="Import your cTrader history, or use Add trade in the sidebar. The dashboard fills in from your first trade."
      action={
        <Button disabled>
          <FileUp aria-hidden strokeWidth={1.5} />
          Import trades
          <Soon />
        </Button>
      }
    />
  );
}

/**
 * The signed-in Dashboard before any trade: the empty Dashboard approved at Gate D
 * (`/lab/empty/dashboard`) with the challenge cards added under the KPI row. Controls that need
 * trades (Filters, date range, Start my day, Import) are shown in place but disabled until then.
 */
export function AppDashboard({
  now,
  account,
  viewMode,
  notice,
  cards,
  nextStep,
}: {
  /** The lab's fixed clock; the real page uses the live UK time. */
  now?: SessionNow;
  account: ReactNode;
  viewMode: ReactNode;
  /** A line under the header, such as the mixed-currency note. */
  notice?: ReactNode;
  /** The challenge cards, already in a `ChallengeGrid`. */
  cards?: ReactNode;
  nextStep: ReactNode;
}) {
  return (
    <AppShell active="dashboard" variant="app" now={now}>
      <div className="flex flex-col gap-6">
        <PageHeader
          breadcrumb="Tracking"
          title="Dashboard"
          soon
          dateRange="This month"
          account={account}
          viewMode={viewMode}
          actions={notice}
        />
        <div className="card-surface flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <p className="type-body flex items-center gap-2">
            <BowGlyph size={20} className="text-bronze" />
            Start my day: not available yet. Your plan will be due by 07:00.
          </p>
          <Button variant="secondary" disabled>
            Start my day
            <Soon />
          </Button>
        </div>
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
        {cards}
        <section aria-label="Getting started" className="card-surface">
          {nextStep}
        </section>
      </div>
    </AppShell>
  );
}

/** Q93: why the money view is off when the selected accounts use different currencies. */
export function MixedNotice({ currencies }: { currencies: readonly Currency[] }) {
  return <p className="type-label text-muted-foreground">Money view is off: {mixedReason(currencies)}. Money is shown per account and never added together; R and pips still work.</p>;
}

/** The challenge cards' grid. */
export function ChallengeGrid({ children }: { children: ReactNode }) {
  // As many cards across as fit, so an ultrawide screen shows three or four, not two stretched ones.
  return <div className="grid grid-cols-1 gap-6 md:grid-cols-[repeat(auto-fill,minmax(26rem,1fr))]">{children}</div>;
}
