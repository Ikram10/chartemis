import { PanelSkeleton } from "@/components/states";
import "server-only";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { CalendarDays, Plus, Upload } from "lucide-react";
import { StreamedContext } from "@/components/shell/page-title";
import { TradesContext } from "@/components/shell/title-contexts";
import { Suspense } from "react";
import { dateKeyIn, type Insight } from "@chartemis/core";
import { JOURNAL_SCOPE, loadDataset } from "@/lib/analytics/dataset";
import { journalTag } from "@/lib/review/links";
import { resolveSelection } from "@/lib/accounts/selection";
import { pageSteps } from "@/lib/steps";
import { StepsProvider } from "@/components/steps-context";
import { CurrencyProvider } from "@/components/currency-context";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LiveFilterBar, LiveFilterChips } from "@/components/filters/live-filter-bar";
import { insightsByDay } from "@/lib/insights/build";
import { loadInsights } from "@/lib/insights/live";
import { AccountControl, currenciesOf, UnitControl, WithSteps } from "@/components/accounts/header-controls";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LivePeriodsView, LiveViewTabs, type LiveTradesView } from "@/components/trades/live-periods";
import { NoTrades } from "@/components/trades/live-trade-table";
import { buttonVariants } from "@/components/ui/button";
import { journalRows, loadTrades, MAX_TRADES_READ } from "@/lib/trades/data";
import { NoMatches } from "@/components/filters/filter-scope";
import type { TradeListRow } from "@/lib/trades/mapping";
import { dayKeyOf, firstWholeWeek, monthPage, periodFigures, tradingDays, tradingWeeks } from "@/lib/trades/periods";
import { FilterChips, FilterControls } from "@/components/filters/filter-bar";
import { scopedJournalTrades, scopedTrades } from "@/lib/analytics/scope";
import { narrowRows } from "@/lib/analytics/narrow";
import { unstable_rethrow } from "next/navigation";
import { asksForFilters, buildFilterSpec, carriedQuery, toSearch, type ParamsInput } from "@/lib/analytics/filter-params";
import { evidenceRefOf, evidenceTradeIds, mistakesCategoryOf } from "@/lib/evidence/live";
import { loadLibrary } from "@/lib/models/data";

export const TRADES_VIEWS: Readonly<Record<LiveTradesView, string>> = { day: "/trades/day", week: "/trades/week", table: "/trades" };

/** The Trades pages' frame (Phase 4B): header with the view tabs, Import and Add trade; the body streams in. */
interface FrameProps {
  view: LiveTradesView;
  pathname: string;
  searchParams: Promise<ParamsInput>;
  children: React.ReactNode;
}

export function TradesFrame(props: FrameProps) {
  return (
    <Suspense fallback={<AppShell active="trades" variant="app"><PanelSkeleton className="h-64" /></AppShell>}>
      <ScopedTradesFrame {...props} />
    </Suspense>
  );
}

async function ScopedTradesFrame(props: FrameProps) {
  const journal = journalTag(await props.searchParams);
  return (
    <AppShell active="trades" variant="app" headerAccount={journal ? undefined : <AccountControl pathname={props.pathname} />}>
      <Suspense fallback={<PanelSkeleton className="h-64" />}>
        <FrameContent {...props} />
      </Suspense>
    </AppShell>
  );
}

const chipTargets = { chipClassName: "pointer-coarse:min-h-11", chipButtonClassName: "pointer-coarse:size-11" };

async function FrameContent({ view, pathname, searchParams, children }: FrameProps) {
  const journal = journalTag(await searchParams) ? await loadDataset(pathname, JOURNAL_SCOPE) : null;
  const spec = journal && buildFilterSpec(journal.sources);
  const steps = journal && pageSteps(journal.trades);
  const currency = journal && resolveSelection(journal.accounts, "all").currency;
  return (
    <div className="flex flex-col gap-3 sm:gap-5">
      <PageHeader
        title="Trades"
        icon={<CalendarDays />}
        // The journal view reads every active live account, so the header-scoped line would disagree with it.
        context={journal ? undefined : <StreamedContext><TradesContext pathname={pathname} searchParams={searchParams} /></StreamedContext>}
        dateRange=""
        controls={journal && spec ? <LiveFilterBar spec={spec} today={dateKeyIn(new Date(), journal.timeZone)} /> : <FilterControls pathname={pathname} />}
        chips={spec ? <LiveFilterChips spec={spec} {...chipTargets} /> : <FilterChips pathname={pathname} {...chipTargets} />}
        account={journal ? <span className="type-label text-muted-foreground">Active live accounts</span> : undefined}
        viewMode={journal && steps ? <ViewModeSwitch percentOff={currency === "mixed"} currency={currency} currencies={currenciesOf(journal.accounts)} steps={steps} /> : <UnitControl pathname={pathname} withSteps />}
        actions={
          <LiveViewTabs
            view={view}
            hrefs={TRADES_VIEWS}
            premium
            actions={
              <>
                <Link href={"/import" as Route} className={buttonVariants({ variant: "secondary", className: "pointer-coarse:min-h-11" })}>
                  <Upload aria-hidden strokeWidth={1.5} /> Import
                </Link>
                {/* The side menu carries Add trade; it is repeated only where that menu is a drawer. */}
                <Link href={"/add-trade" as Route} className={buttonVariants({ className: "pointer-coarse:min-h-11 min-[960px]:hidden" })}>
                  <Plus aria-hidden strokeWidth={2} /> Add trade
                </Link>
              </>
            }
          />
        }
      />
      <Suspense fallback={<PanelSkeleton className="h-64" />}>
        {steps ? (
          <CurrencyProvider value={currency}><StepsProvider value={steps}>{children}</StepsProvider></CurrencyProvider>
        ) : <WithSteps notice pathname={pathname}>{children}</WithSteps>}
      </Suspense>
    </div>
  );
}

export async function tradesForView(pathname: string, searchParams: Promise<ParamsInput>) {
  const params = await searchParams;
  const tag = journalTag(params);
  if (!tag) {
    const data = await loadTrades(pathname);
    const narrowed = data.trades.length ? await narrowedFor(pathname, data.trades, data.timeZone, searchParams) : { rows: [], scope: null, failed: false };
    return { ...data, ...narrowed };
  }
  const { dataset, trades, range } = await scopedJournalTrades(pathname, params, tag);
  const { accounts, timeZone, capped } = dataset;
  const rows = await journalRows(pathname, trades);
  return {
    accounts, timeZone, capped, rows, trades: dataset.trades, selection: resolveSelection(accounts, "all"), reasonsUnread: false,
    scope: { label: `${range.label} · Monday to Friday · Active live accounts` }, failed: false,
  };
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
  readonly scope: { readonly label: string; /** Set for an evidence list: the same page without it. */ readonly clearHref?: string } | null;
}

export async function narrowedFor(pathname: string, rows: readonly TradeListRow[], timeZone: string, searchParams: Promise<ParamsInput>): Promise<Narrowed> {
  const params = await searchParams;
  // N05 "Open in Trades": `evidence=` keeps the page's filters and dates and lists only the cost
  // figure's own trades among them (the sheet's builder), never a trade the sheet doesn't list.
  const ref = evidenceRefOf(params);
  try {
    const scoped = await scopedTrades(pathname, searchParams);
    if (ref) {
      const ids = evidenceTradeIds(ref, scoped.trades, scoped.dataset, mistakesCategoryOf((await loadLibrary(pathname)).library));
      const rest = new URLSearchParams(carriedQuery(params)).toString();
      // Loaded by id, not taken from the table's own read (newest 20,000 by open time), so a long-held
      // trade that closed recently is never missing from the list (Codex, 15 Dec).
      return {
        rows: await journalRows(pathname, scoped.trades.filter((t) => ids.has(t.id))),
        failed: false,
        scope: { label: `${scoped.range.label}${scoped.filtered ? " · filtered" : ""} · the trades behind a cost figure`, clearHref: `${pathname}${rest ? `?${rest}` : ""}` },
      };
    }
    const narrowed = scoped.filtered || scoped.range.preset !== "all";
    return { rows: narrowRows(rows, scoped, timeZone), failed: false, scope: narrowed ? { label: `${scoped.range.label}${scoped.filtered ? " · filtered" : ""}` } : null };
  } catch (e) {
    unstable_rethrow(e);
    const asked = ref !== null || asksForFilters(params);
    return asked ? { rows: [], failed: true, scope: null } : { rows: [...rows], failed: false, scope: null };
  }
}

/** Past the safety cap, filters only see the newest 20,000 trades: said where it applies. */
export function CappedScope({ capped, scope }: { capped: boolean; scope: Narrowed["scope"] }) {
  if (!scope) return null;
  return (
    <p className="type-label text-muted-foreground" role="status">
      {capped ? `Filtered within your newest ${MAX_TRADES_READ.toLocaleString("en-GB")} trades: ` : "Filtered: "}
      {scope.label}
      {scope.clearHref ? (
        <>
          {" · "}
          <Link href={scope.clearHref as Route} className="pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center text-foreground underline underline-offset-2 hover:no-underline">
            Show every trade these filters select
          </Link>
        </>
      ) : null}
    </p>
  );
}

/** Every trade chosen closed in or before the oldest week the read reaches, which may not be whole. */
function BeforeWholeWeeks() {
  return (
    <p className="type-body card-surface p-6 text-muted-foreground" role="status">
      These trades closed before the oldest full week this page can show. The Table lists them.
    </p>
  );
}

/** The reasons typed on missed rules couldn't be read: said, so their absence never reads as none typed. */
export function ReasonsUnread() {
  return (
    <p className="type-label text-warn" role="status">
      The reasons you typed on missed rules couldn&apos;t be read. Reload the page to try again.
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



/** The same view on another month, keeping its filters and dates. */
function monthHref(pathname: string, params: ParamsInput, month: string | null): Route | null {
  if (!month) return null;
  const q = new URLSearchParams(toSearch(params));
  q.set("month", month);
  return `${pathname}?${q}` as Route;
}

/** Day or Week on the selected accounts' trades, in the user's zone: the totals and calendar over all of them, the cards one month at a time. */
export async function PeriodsBody({ view, searchParams }: { view: "day" | "week"; searchParams: Promise<ParamsInput> }) {
  const { trades: all, capped, accounts, selection, timeZone, rows: read, failed, scope, reasonsUnread } = await tradesForView(TRADES_VIEWS[view], searchParams);
  if (!all.length) return <NoTrades canAdd={accounts.some((a) => a.status === "active")} />;
  if (failed) return <FiltersUnavailable />;
  if (!read.length) return <NoMatches />;
  // Past the cap the oldest week read may be missing trades: it is left out, so every week and day
  // shown is whole (server-code-reviewer, 27 Nov). Where the read stops is told by all of it, never by
  // what the filters leave (Codex, #268).
  const from = capped ? firstWholeWeek(all, timeZone) : null;
  const trades = from ? read.filter((t) => dayKeyOf(t, timeZone) >= from) : read;
  if (!trades.length) return <BeforeWholeWeeks />;
  const periodAccounts = selection.accounts.map((a) => ({ id: a.id, currency: a.currency, breakevenR: a.breakevenR, startBalance: a.baseBalance }));
  const params = await searchParams;
  const asked = toSearch(params).get("month") ?? undefined;
  const days = tradingDays(trades, periodAccounts, timeZone);
  const day = monthPage(days, asked);
  const week = monthPage(view === "week" ? tradingWeeks(trades, periodAccounts, timeZone) : [], asked);
  const { month, earlier, later } = view === "day" ? day : week;
  const insights = view === "day" ? await dayInsights(TRADES_VIEWS.day, day.items.flatMap((d) => d.rows), Boolean(journalTag(params))) : undefined;
  const list = (
    <LivePeriodsView
      premium
      view={view}
      days={view === "day" ? day.items : []}
      weeks={week.items}
      calendarDays={days.map(({ key, dateLabel, figures }) => ({ key, dateLabel, figures }))}
      months={{ month, shown: asked ? month : null, earlier, earlierHref: monthHref(TRADES_VIEWS[view], params, earlier), later, laterHref: monthHref(TRADES_VIEWS[view], params, later) }}
      total={periodFigures(trades, periodAccounts)}
      capped={capped}
      scope={scope ? `${capped ? `newest ${MAX_TRADES_READ.toLocaleString("en-GB")} · ` : ""}${scope.label}` : undefined}
      today={dateKeyIn(new Date(), timeZone)}
      table={{
        timeZone,
        currencyOf: Object.fromEntries(accounts.map((a) => [a.id, a.currency])),
        startBalanceOf: Object.fromEntries(accounts.map((a) => [a.id, a.baseBalance])),
      }}
      dayHref={TRADES_VIEWS.day}
      insights={insights}
    />
  );
  return reasonsUnread ? (
    <div className="flex flex-col gap-3">
      <ReasonsUnread />
      {list}
    </div>
  ) : (
    list
  );
}

/** The day cards' insights (5E-ii), by close day; none when they can't be worked out (the cards show without them). */
async function dayInsights(pathname: string, rows: readonly TradeListRow[], journal: boolean): Promise<Record<string, Insight[]> | undefined> {
  try {
    const dataset = await loadDataset(pathname, journal ? JOURNAL_SCOPE : undefined);
    const ids = new Set(rows.map((r) => r.id));
    const shown = dataset.trades.filter((t) => ids.has(t.id));
    const insights = await loadInsights(pathname, dataset, shown);
    return insights ? insightsByDay(insights.list) : undefined;
  } catch (e) {
    unstable_rethrow(e);
    return undefined;
  }
}
