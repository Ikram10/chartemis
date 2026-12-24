"use client";

import { LayoutDashboard } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/shell/app-shell";
import { PAGE_GUTTER, PAGE_WIDTH } from "@/components/shell/page-width";
import { useLabPremiumPreview, usePremiumDashboard } from "@/components/shell/use-premium-design";
import type { SessionNow } from "@/components/shell/session-indicator";
import { PageHeader } from "@/components/shell/page-header";
import { InfoTip } from "@/components/info-tip";
import { EmptyKpiRow } from "@/components/dashboard/live-kpis";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { Unread } from "@/components/unread";
import { mixedReason } from "@/lib/accounts/selection";
import type { Currency } from "@/lib/accounts/model";

/** The KPI row before any trade: every figure "—", never 0, with its definition. */
export const EmptyKpis = EmptyKpiRow;

/**
 * A part of the Dashboard whose trades couldn't be read: one plain line, never figures that might
 * be wrong (a card on the base balance would show a hit limit as clear).
 */
export function FiguresUnavailable({ label = "Figures", what = "Your figures" }: { label?: string; what?: string }) {
  return (
    <section aria-label={label} className="card-surface p-5">
      <Unread what={what} />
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
  importPath = "/import",
  addTradePath = "/add-trade",
}: {
  activeAccounts: number;
  totalAccounts: number;
  accountsPath: string;
  /** Getting started is on the page and leads. */
  guided?: boolean;
  /** Trades are in: the dashboard has filled in, so there is no next step to show. */
  hasTrades?: boolean;
  importPath?: string;
  addTradePath?: string;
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
  // While Getting started shows, it leads; no second primary here (V1.1 P0-3).
  if (guided) return <EmptyState title="No trades yet" description="The dashboard fills in from your first trade." />;
  return (
    <EmptyState
      title="No trades yet"
      description="The dashboard fills in from your first trade."
      action={
        // The page's one primary while it is empty: the sidebar's Add trade is outline.
        <div className="flex flex-wrap justify-center gap-2">
          <Link href={importPath as Route} className={buttonVariants()}>
            Import trades
          </Link>
          <Link href={addTradePath as Route} className={buttonVariants({ variant: "outline" })}>
            Add trade
          </Link>
        </div>
      }
    />
  );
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
  todayBelow,
  cards,
  widgets,
  kpis,
  dateRange = "This month",
  period,
  nextStep,
  controls,
  chips,
  context,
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
  /** The Today card once trades are in: below the charts, so the figures lead (Ikram, 29 Nov 2026). */
  todayBelow?: ReactNode;
  /** The challenge cards, already in a `ChallengeGrid`. */
  cards?: ReactNode;
  /** Rows 2–5 of the Dashboard (Phase 5B), once trades exist. */
  widgets?: ReactNode;
  /** The KPI row on real trades; without it, the "—" row before any trade. */
  kpis?: ReactNode;
  /** The period the figures cover, shown in the header. */
  dateRange?: string;
  /** The period the figures cover, as plain text while Filters and Date range aren't built. */
  period?: string;
  nextStep: ReactNode;
  /** The live Filters and Date range (Phase 5A), and their chips. */
  controls?: ReactNode;
  chips?: ReactNode;
  /** The title's context line (Ikram, 9 Dec 2026), streamed. */
  context?: ReactNode;
}) {
  const premiumDashboard = usePremiumDashboard();
  // Signed in, the shell sets the width.
  const preview = useLabPremiumPreview();
  return (
    <AppShell active="dashboard" variant="app" now={now} headerAccount={account}>
      <div
        data-dashboard-gutter={premiumDashboard ? "v4b" : undefined}
        className={cn(preview && PAGE_GUTTER)}
      >
        <div
          data-dashboard-shell={premiumDashboard ? "v4b" : undefined}
          className={cn("flex flex-col", preview && PAGE_WIDTH.data, premiumDashboard ? "gap-3 sm:gap-5" : "gap-6")}
        >
          <PageHeader title="Dashboard" icon={<LayoutDashboard />} context={context} soon={!controls} dateRange={dateRange} period={period} account={account} viewMode={viewMode} actions={notice} controls={controls} chips={chips} />
          {gettingStarted}
          {today}
          {kpis === undefined ? <EmptyKpis /> : kpis}
          {/* Once trades exist the charts follow the KPI row (Ikram, 29 Nov 2026: row 2 above the fold);
              the Today card and the challenge cards come after them. Before any trade there are no
              charts, so the challenge cards sit under the KPI row as before. */}
          {/* On a phone the Today card comes straight after the KPI row, before the charts (V1.1 P0-8). */}
          {/* Audit P2-8 (Ikram, 10 Dec 2026): once trades exist the page has two labelled bands, the
              period's edge first (rows 2–3 stay above the fold, 29 Nov) and today's room and limits
              after. Before any trade there are no charts, so neither heading shows. */}
          <div className="group/bands contents">
            <Band id="band-edge" title="Your edge" headingClassName="hidden group-has-[[data-dashboard-grid]]/bands:flex" className="max-md:order-2 [&:not(:has(>:not(h2)))]:hidden">
              {widgets}
            </Band>
            <Band
              id="band-account"
              title="Your account today"
              headingClassName="hidden group-has-[[data-dashboard-grid]]/bands:flex"
              className={cn(
                "max-md:order-1 [&:not(:has(>div:not(:empty)))]:hidden",
                premiumDashboard ? "md:group-has-[[data-dashboard-grid]]/bands:mt-5" : "md:group-has-[[data-dashboard-grid]]/bands:mt-6",
              )}
            >
              <div className={cn("flex flex-col empty:hidden", premiumDashboard ? "gap-3 sm:gap-5" : "gap-6")}>{todayBelow}</div>
              <div className={cn("flex flex-col empty:hidden", premiumDashboard ? "gap-3 sm:gap-5" : "gap-6")}>{cards}</div>
            </Band>
          </div>
          <section aria-label="Next step" className="card-surface empty:hidden max-md:order-2">
            {nextStep}
          </section>
        </div>
      </div>
    </AppShell>
  );
}

/** A labelled band of the Dashboard: a quiet muted label over its cards, no rule (audit P2-8; quieter, Ikram 10 Dec 2026). */
function Band({ id, title, className, headingClassName, children }: { id: string; title: string; className?: string; headingClassName?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-2", className)}>
      <h2 id={id} className={cn("type-label font-normal text-muted-foreground", headingClassName)}>
        {title}
      </h2>
      {children}
    </section>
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
  const premiumDashboard = usePremiumDashboard();
  // As many cards across as fit; with fewer cards than tracks they stretch to fill the row (auto-fit).
  return (
    <div
      className={cn(
        "grid grid-cols-1 md:grid-cols-[repeat(auto-fit,minmax(26rem,1fr))]",
        premiumDashboard ? "gap-3 sm:gap-5" : "gap-6",
      )}
    >
      {children}
    </div>
  );
}
