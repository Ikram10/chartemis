"use client";

import { CalendarDays, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePageCurrency } from "@/components/currency-context";
import { FilterPanel, type FilterCategory } from "@/components/filter-panel";
import { usePageSteps } from "@/components/steps-context";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/info-tip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ViewLabelContext, ViewModeSwitch } from "@/components/view-mode-switch";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { mixedReason } from "@/lib/accounts/selection";
import { PageTitle } from "./page-title";
import { PAGE_TOOL_ID } from "./page-tool";
import { useHeaderAccountSlot } from "./header-account-slot";
import { useLiveShell, usePremiumDesign } from "./use-premium-design";
import { chipLabel, useFilters } from "@/lib/filters";
import { cn } from "@/lib/utils";
import { shownMode, useViewMode, type ViewMode } from "@/lib/view-mode";

const MODE_LABEL: Record<ViewMode, string> = { r: "R", currency: "$", percent: "%", pips: "Pips", privacy: "Privacy" };

/** Live URL filter/range state reported by `LiveFilterBar` so the folded mobile View button stays in sync. */
export interface HeaderSummary {
  readonly rangeLabel?: string;
  readonly filterCount: number;
}

const HeaderSummaryContext = createContext<((summary: HeaderSummary | null) => void) | null>(null);

export function useReportHeaderSummary(rangeLabel: string | undefined, filterCount: number) {
  const report = useContext(HeaderSummaryContext);
  useEffect(() => {
    if (!report) return;
    report({ rangeLabel, filterCount });
  }, [report, rangeLabel, filterCount]);
  useEffect(() => () => report?.(null), [report]);
}

export interface PageHeaderProps {
  /** A small line over the title. Pages no longer use one (3R-iv, ux-review U2: no "Tracking"). */
  readonly breadcrumb?: string;
  readonly title: string;
  /** The page's own sidebar icon, as an element, in a tile beside the title (Ikram, 9 Dec 2026). */
  readonly icon?: ReactNode;
  /** One line of live context under the title, e.g. "Thu 19 Nov · 12 trades in view" (Ikram, 9 Dec 2026). */
  readonly context?: ReactNode;
  readonly filterCategories?: readonly FilterCategory[];
  /** No Filters or Date range: nothing to filter before the first trade. */
  readonly soon?: boolean;
  /** Opens the Filters panel on load (the lab's `?filters=open`). */
  readonly filtersOpen?: boolean;
  readonly dateRange: string;
  /** While Filters and Date range are hidden: the period the figures cover, as plain text (no picker). */
  readonly period?: string;
  readonly account: ReactNode;
  /** Replaces the default unit switch, e.g. one that knows the selection's currency. */
  readonly viewMode?: ReactNode;
  /** The last group in the toolbar: what you can do with the page, e.g. Export PDF. */
  readonly tools?: ReactNode;
  /** Under the controls on the right, e.g. the mixed-currency note. */
  readonly actions?: ReactNode;
  /**
   * The live app's Filters and Date range (Phase 5A, kept in the URL), in place of the lab's store-driven
   * ones; `chips` are its active-filter chips, shown under the header.
   */
  readonly controls?: ReactNode;
  readonly chips?: ReactNode;
}

/**
 * design-direction §2.1: breadcrumb over the page title; on the right Filters (a chip with the
 * count and a clear ✕), Date range, Account selector and the view-mode switch. Active filters show
 * as removable chips under the header.
 */
export function PageHeader({ breadcrumb, title, icon, context, filterCategories = [], soon = false, filtersOpen, dateRange, period, account, viewMode, tools, actions, controls, chips }: PageHeaderProps) {
  const premium = usePremiumDesign();
  const live = useLiveShell();
  const [liveLabel, setLiveLabel] = useState<string | null>(null);
  const headerSlot = useHeaderAccountSlot();
  const pageCurrency = usePageCurrency();
  const pageSteps = usePageSteps();
  const accountRelocated = headerSlot.relocated;
  const showAccount = Boolean(account) && !accountRelocated;
  const resolved = !live && accountRelocated ? headerSlot.resolved : null;
  const fixtureCurrencyMismatch =
    viewMode === undefined &&
    resolved !== null &&
    resolved.currency !== null &&
    resolved.currency !== "mixed" &&
    resolved.currency !== "USD";
  const moneyDisabledReason = fixtureCurrencyMismatch ? `sample figures are in USD, not ${resolved.currency}` : null;
  const slotMixedNotice =
    accountRelocated && viewMode === undefined && resolved?.currency === "mixed"
      ? resolved.currencies
      : null;
  const slotMismatchNotice = fixtureCurrencyMismatch ? resolved.currency : null;
  const labMoneyOff = Boolean(slotMixedNotice || slotMismatchNotice);
  const filters = useFilters();
  const [open, setOpen] = useState(filtersOpen ?? false);
  const count = filters.selected.length;
  const [liveSummary, setLiveSummary] = useState<HeaderSummary | null>(null);
  const activeRange = liveSummary?.rangeLabel || period || dateRange;
  const activeCount = controls ? (liveSummary?.filterCount ?? 0) : count;
  // On a phone the controls fold behind one View button, so the page starts near the top (V1.1 P0-8).
  const [viewOpen, setViewOpen] = useState(false);
  const viewButton = useRef<HTMLButtonElement>(null);
  const rawMode = useViewMode((s) => s.mode);
  const moneyOff = pageCurrency === "mixed" || pageCurrency === null || Boolean(moneyDisabledReason);
  const effectiveMode = shownMode(rawMode, moneyOff, pageSteps.step === null, labMoneyOff);
  const modeLabel =
    effectiveMode === "currency" && pageCurrency && pageCurrency !== "mixed"
      ? CURRENCY_SYMBOL[pageCurrency]
      : MODE_LABEL[effectiveMode];
  // From `md` the header sticks to the top and compacts once the page scrolls under it (Ikram, 8 Dec 2026).
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const hasSecondary = Boolean(chips || (count && !controls) || actions || slotMixedNotice || slotMismatchNotice);

  return (
    <>
      <div
        data-stuck={stuck || undefined}
        className={cn(
          "flex flex-col gap-4 md:sticky md:top-0 md:z-30 md:bg-background md:pt-5 md:pb-3 print:static",
          premium ? "md:-mx-4 md:-mt-4 md:px-4 min-[960px]:-mx-6 min-[960px]:-mt-6 min-[960px]:px-6" : "md:-mx-6 md:-mt-6 md:px-6",
          // Only the look changes when stuck, never the height, so the page under it never jumps.
          "transition-shadow duration-(--duration-ui) md:data-stuck:shadow-[0_1px_0_0_var(--ct-border)]",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            {breadcrumb ? <p className="type-label text-muted-foreground">{breadcrumb}</p> : null}
            <PageTitle title={title} icon={icon} context={context} compact={stuck} />
            {/* On a printed page the controls are hidden, so the period they set is written out (5F). */}
            {activeRange ? <p className="type-label hidden text-muted-foreground print:block">{activeRange}</p> : null}
          </div>
          <Button
            ref={viewButton}
            variant="secondary"
            className="max-w-full sm:hidden print:hidden max-sm:min-h-10"
            aria-expanded={viewOpen}
            aria-controls="page-view-controls"
            onClick={() => setViewOpen((o) => !o)}
          >
            <SlidersHorizontal aria-hidden strokeWidth={1.5} className="shrink-0" />
            <span className="min-w-0 truncate">
              View · {[activeRange, liveLabel ?? modeLabel].filter(Boolean).join(" · ")}
              {activeCount ? ` · ${activeCount} ${activeCount === 1 ? "filter" : "filters"}` : ""}
            </span>
            <ChevronDown aria-hidden strokeWidth={1.5} className={cn("shrink-0 transition-transform", viewOpen && "rotate-180")} />
          </Button>
          <div
            id="page-view-controls"
            role="group"
            aria-label="Page controls"
            data-tap-group
            className={cn("header-toolbar max-w-full print:hidden max-sm:w-full", !viewOpen && "max-sm:hidden")}
            // Esc folds the controls away again, back on the View button (a popover inside closes first).
            onKeyDown={(e) => {
              if (e.key !== "Escape" || !viewOpen || e.defaultPrevented) return;
              setViewOpen(false);
              viewButton.current?.focus();
            }}
          >
            {/*
             * One toolbar in groups (Ikram, 8 Dec 2026): what you're looking at (accounts, dates), how it is
             * narrowed (filters, views), how it is shown (units, privacy).
             */}
            {showAccount ? (
              typeof account === "string" ? (
                <Button variant="secondary">
                  {account} <ChevronDown aria-hidden strokeWidth={1.5} />
                </Button>
              ) : (
                account
              )
            ) : null}
            {showAccount ? <span aria-hidden className="toolbar-divider" /> : null}
            {/* Before the first trade there is nothing to filter: Filters and Date range aren't shown (3R-iv). */}
            {soon && period ? (
              <>
                <span className="type-label inline-flex h-8 items-center px-2 text-muted-foreground">{period}</span>
                <span aria-hidden className="toolbar-divider" />
              </>
            ) : null}
            {controls ? (
              <>
                <HeaderSummaryContext.Provider value={setLiveSummary}>{controls}</HeaderSummaryContext.Provider>
                <span aria-hidden className="toolbar-divider" />
              </>
            ) : null}
            {soon || controls ? null : (
              <>
                <Button variant="secondary">
                  <CalendarDays aria-hidden strokeWidth={1.5} /> {dateRange} <ChevronDown aria-hidden strokeWidth={1.5} />
                </Button>
                <span aria-hidden className="toolbar-divider" />
                <span className="inline-flex h-8 items-center rounded-md">
                  <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger render={<Button variant="secondary" data-changed={count ? "" : undefined} className={count ? "rounded-r-none" : undefined} />}>
                      <SlidersHorizontal aria-hidden strokeWidth={1.5} />
                      {count ? `${count} ${count === 1 ? "filter" : "filters"}` : "Filters"}
                      <ChevronDown aria-hidden strokeWidth={1.5} />
                    </PopoverTrigger>
                    <PopoverContent align="start" collisionPadding={16} className="w-[680px] max-w-[calc(100vw-2rem)] p-0">
                      <FilterPanel categories={filterCategories} selection={filters} onClose={() => setOpen(false)} />
                    </PopoverContent>
                  </Popover>
                  {count ? (
                    <Button variant="secondary" size="icon-sm" className="mr-0.5" aria-label="Clear all filters" onClick={filters.clear}>
                      <X aria-hidden strokeWidth={1.5} />
                    </Button>
                  ) : null}
                </span>
                <span aria-hidden className="toolbar-divider" />
              </>
            )}
            {viewMode === undefined ? (
              <ViewModeSwitch
                currency={accountRelocated ? (headerSlot.resolved?.currency ?? undefined) : undefined}
                currencies={accountRelocated ? headerSlot.resolved?.currencies : undefined}
                moneyDisabledReason={moneyDisabledReason}
                percentOff={labMoneyOff}
              />
            ) : (
              <ViewLabelContext.Provider value={live ? setLiveLabel : null}>{viewMode}</ViewLabelContext.Provider>
            )}
            {tools ? (
              <>
                <span aria-hidden className="toolbar-divider" />
                <span id={PAGE_TOOL_ID} className="contents" />
                {tools}
              </>
            ) : null}
          </div>
        </div>
      </div>
      {hasSecondary ? (
        <div data-header-secondary className="-mt-2 flex flex-col gap-3">
          {chips ?? null}
          {count && !controls ? (
            <ul className="flex flex-wrap gap-2" aria-label="Active filters">
              {filters.selected.map((key) => (
                <li key={key}>
                  <span className="type-label inline-flex h-7 items-center gap-1 rounded-sm bg-raised pr-1 pl-2.5 max-sm:min-h-10">
                    {chipLabel(key)}
                    <Button variant="ghost" size="icon-xs" className="max-sm:size-9" aria-label={`Remove filter ${chipLabel(key)}`} onClick={() => filters.remove(key)}>
                      <X aria-hidden strokeWidth={1.5} />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {slotMixedNotice ? (
            <p className="type-label flex items-center gap-1.5 text-muted-foreground">
              Money view is off: {mixedReason(slotMixedNotice)}.
              <InfoTip label="Why is the money view off?" text="Money is shown per account and never added together across currencies. R and pips still work." />
            </p>
          ) : slotMismatchNotice ? (
            <p className="type-label flex items-center gap-1.5 text-muted-foreground">
              Money view is off: sample figures are in USD, not {slotMismatchNotice}.
              <InfoTip label="Why is the money view off?" text="This lab preview uses USD sample trades (FTMO 100k), so money amounts aren't relabeled to another currency. R and pips still work." />
            </p>
          ) : null}
          {actions}
        </div>
      ) : null}
    </>
  );
}
