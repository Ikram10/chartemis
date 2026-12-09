import "server-only";
import type { Route } from "next";
import Link from "next/link";
import { CalendarDays, Plus, Upload } from "lucide-react";
import { StreamedContext } from "@/components/shell/page-title";
import { TradesContext } from "@/components/shell/title-contexts";
import { Suspense } from "react";
import { dateKeyIn, type Insight } from "@chartemis/core";
import { loadDataset } from "@/lib/analytics/dataset";
import { insightsByDay } from "@/lib/insights/build";
import { loadInsights } from "@/lib/insights/live";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LivePeriodsView, LiveViewTabs, type LiveTradesView } from "@/components/trades/live-periods";
import { NoTrades } from "@/components/trades/live-trade-table";
import { buttonVariants } from "@/components/ui/button";
import { loadTrades, TRADES_PAGE } from "@/lib/trades/data";
import { NoMatches } from "@/components/filters/filter-scope";
import type { TradeListRow } from "@/lib/trades/mapping";
import { dayKeyOf, periodFigures, tradingDays, tradingWeeks } from "@/lib/trades/periods";
import { FilterChips, FilterControls } from "@/components/filters/filter-bar";
import { scopedTrades } from "@/lib/analytics/scope";
import { narrowRows } from "@/lib/analytics/narrow";
import { unstable_rethrow } from "next/navigation";
import { asksForFilters, type ParamsInput } from "@/lib/analytics/filter-params";

export const TRADES_VIEWS: Readonly<Record<LiveTradesView, string>> = { day: "/trades/day", week: "/trades/week", table: "/trades" };

/** The Trades pages' frame (Phase 4B): header with the view tabs, Import and Add trade; the body streams in. */
export function TradesFrame({ view, pathname, searchParams, children }: { view: LiveTradesView; pathname: string; searchParams: Promise<ParamsInput>; children: React.ReactNode }) {
  return (
    <AppShell active="trades" variant="app">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Trades"
          icon={<CalendarDays />}
          context={
            <StreamedContext>
              <TradesContext pathname={pathname} searchParams={searchParams} />
            </StreamedContext>
          }
          dateRange=""
          controls={<FilterControls pathname={pathname} />}
          chips={<FilterChips pathname={pathname} />}
          account={<AccountControl pathname={pathname} />}
          viewMode={<UnitControl pathname={pathname} />}
          actions={
            <div className="flex flex-wrap gap-2">
              <LiveViewTabs view={view} hrefs={TRADES_VIEWS} />
              <Link href={"/import" as Route} className={buttonVariants({ variant: "secondary" })}>
                <Upload aria-hidden strokeWidth={1.5} /> Import
              </Link>
              <Link href={"/add-trade" as Route} className={buttonVariants()}>
                <Plus aria-hidden strokeWidth={2} /> Add trade
              </Link>
            </div>
          }
        />
        <Suspense fallback={<div aria-hidden className="card-surface h-64" />}>{children}</Suspense>
      </div>
    </AppShell>
  );
}

/**
 * The page's rows, narrowed by the URL. On a failed analytics read every row shows only while the URL
 * asks for no filter or range; otherwise the rows are withheld (`failed`), never shown unfiltered under
 * active chips (server-code-reviewer, 29 Nov).
 */
export interface Narrowed {
  readonly rows: TradeListRow[];
  readonly failed: boolean;
  /** Set when the URL narrows the trades: what the header's filters and dates cover. */
  readonly scope: { readonly label: string } | null;
}

export async function narrowedFor(pathname: string, rows: readonly TradeListRow[], timeZone: string, searchParams: Promise<ParamsInput>): Promise<Narrowed> {
  try {
    const scoped = await scopedTrades(pathname, searchParams);
    const narrowed = scoped.filtered || scoped.range.preset !== "all";
    return { rows: narrowRows(rows, scoped, timeZone), failed: false, scope: narrowed ? { label: `${scoped.range.label}${scoped.filtered ? " · filtered" : ""}` } : null };
  } catch (e) {
    unstable_rethrow(e);
    const asked = asksForFilters(await searchParams);
    return asked ? { rows: [], failed: true, scope: null } : { rows: [...rows], failed: false, scope: null };
  }
}

/** Past the 500-trade cap, filters only see the newest 500 (ui-reviewer, 29 Nov): said where it applies. */
export function CappedScope({ capped, scope }: { capped: boolean; scope: Narrowed["scope"] }) {
  if (!scope) return null;
  return (
    <p className="type-label text-muted-foreground" role="status">
      {capped ? `Filtered within your newest ${TRADES_PAGE} trades: ` : "Filtered: "}
      {scope.label}
    </p>
  );
}

export function FiltersUnavailable() {
  return (
    <p className="type-body card-surface p-6 text-muted-foreground" role="status">
      Your filters couldn&apos;t be applied just now. Reload the page, or clear the filters to see every trade.
    </p>
  );
}



/** Day or Week on the selected accounts' trades (newest 500), in the user's zone. */
export async function PeriodsBody({ view, searchParams }: { view: "day" | "week"; searchParams: Promise<ParamsInput> }) {
  const { trades: all, capped, accounts, selection, timeZone } = await loadTrades(TRADES_VIEWS[view]);
  if (!all.length) return <NoTrades canAdd={accounts.some((a) => a.status === "active")} />;
  const { rows: read, failed, scope } = await narrowedFor(TRADES_VIEWS[view], all, timeZone, searchParams);
  if (failed) return <FiltersUnavailable />;
  if (!read.length) return <NoMatches />;
  // Past the cap the oldest week read may be missing trades: it is left out, so every week and day
  // shown is whole (server-code-reviewer, 27 Nov).
  const trades = capped ? withoutOldestWeek(read, timeZone) : read;
  const periodAccounts = selection.accounts.map((a) => ({ id: a.id, currency: a.currency, breakevenR: a.breakevenR, startBalance: a.baseBalance }));
  const insights = view === "day" ? await dayInsights(TRADES_VIEWS.day, trades) : undefined;
  return (
    <LivePeriodsView
      view={view}
      days={tradingDays(trades, periodAccounts, timeZone)}
      weeks={view === "week" ? tradingWeeks(trades, periodAccounts, timeZone) : []}
      total={periodFigures(trades, periodAccounts)}
      capped={capped}
      scope={scope ? `${capped ? "newest 500 · " : ""}${scope.label}` : undefined}
      today={dateKeyIn(new Date(), timeZone)}
      table={{ timeZone, currencyOf: Object.fromEntries(accounts.map((a) => [a.id, a.currency])) }}
      dayHref={TRADES_VIEWS.day}
      insights={insights}
    />
  );
}

/** The day cards' insights (5E-ii), by close day; none when they can't be worked out (the cards show without them). */
async function dayInsights(pathname: string, rows: readonly TradeListRow[]): Promise<Record<string, Insight[]> | undefined> {
  try {
    const dataset = await loadDataset(pathname);
    const ids = new Set(rows.map((r) => r.id));
    const shown = dataset.trades.filter((t) => ids.has(t.id));
    const insights = await loadInsights(pathname, dataset, shown);
    return insights ? insightsByDay(insights.list) : undefined;
  } catch (e) {
    unstable_rethrow(e);
    return undefined;
  }
}

/** The trades without the oldest Monday-start week among them. */
function withoutOldestWeek(rows: readonly TradeListRow[], timeZone: string): TradeListRow[] {
  const monday = (t: TradeListRow) => {
    const key = dayKeyOf(t, timeZone);
    const d = new Date(`${key}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  // Trades are read newest-open first, so anything older than the oldest open read may be missing:
  // every week up to and including the one that open falls in is left out.
  const oldestOpen = rows.map((t) => t.openedAt).sort()[0]!;
  const cut = monday({ ...rows[0]!, closedAt: oldestOpen, openedAt: oldestOpen });
  const kept = rows.filter((t) => monday(t) > cut);
  return kept.length ? kept : [...rows];
}
