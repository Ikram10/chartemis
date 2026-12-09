"use client";

import { CalendarDays, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FilterPanel, type FilterCategory } from "@/components/filter-panel";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { chipLabel, useFilters } from "@/lib/filters";
import { cn } from "@/lib/utils";
import { useViewMode, type ViewMode } from "@/lib/view-mode";

const MODE_LABEL: Record<ViewMode, string> = { r: "R", currency: "$", percent: "%", pips: "Pips", privacy: "Privacy" };

export interface PageHeaderProps {
  /** A small line over the title. Pages no longer use one (3R-iv, ux-review U2: no "Tracking"). */
  readonly breadcrumb?: string;
  readonly title: string;
  /**
   * The page's own sidebar icon, in a tile beside the title (page title trial, Ikram 9 Dec 2026).
   * Lab only until approved.
   */
  readonly icon?: ReactNode;
  /** One line of live context under the title, e.g. "Thu 19 Nov · 12 trades this month" (same trial). */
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
export function PageHeader({ breadcrumb, title, icon, context, filterCategories = [], soon = false, filtersOpen, dateRange, period, account, viewMode, actions, controls, chips }: PageHeaderProps) {
  const filters = useFilters();
  const [open, setOpen] = useState(filtersOpen ?? false);
  const count = filters.selected.length;
  // On a phone the controls fold behind one View button, so the page starts near the top (V1.1 P0-8).
  const [viewOpen, setViewOpen] = useState(false);
  const viewButton = useRef<HTMLButtonElement>(null);
  const mode = useViewMode((s) => s.mode);
  // From `md` the header sticks to the top and compacts once the page scrolls under it (Ikram, 8 Dec 2026).
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      data-stuck={stuck || undefined}
      className={cn(
        "flex flex-col gap-4 md:sticky md:top-0 md:z-30 md:-mx-6 md:-mt-6 md:bg-background md:px-6 md:pt-6 md:pb-3 print:static",
        // Only the look changes when stuck, never the height, so the page under it never jumps.
        "transition-shadow duration-(--duration-ui) md:data-stuck:shadow-[0_1px_0_0_var(--ct-border)]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {icon ? <PageIcon>{icon}</PageIcon> : null}
          <div className="flex min-w-0 flex-col gap-0.5">
            {breadcrumb ? <p className="type-label text-muted-foreground">{breadcrumb}</p> : null}
            <h1 className={cn("type-page-title transition-[font-size] duration-(--duration-ui)", stuck && "md:text-lg")}>{title}</h1>
            {context ? <p className="type-label truncate text-muted-foreground tabular-nums print:hidden">{context}</p> : null}
            {/* On a printed page the controls are hidden, so the period they set is written out (5F). */}
            {period || dateRange ? <p className="type-label hidden text-muted-foreground print:block">{period || dateRange}</p> : null}
          </div>
        </div>
        <Button
          ref={viewButton}
          variant="secondary"
          className="sm:hidden print:hidden"
          aria-expanded={viewOpen}
          aria-controls="page-view-controls"
          onClick={() => setViewOpen((o) => !o)}
        >
          <SlidersHorizontal aria-hidden strokeWidth={1.5} />
          View · {[period || dateRange, MODE_LABEL[mode]].filter(Boolean).join(" · ")}
          {count ? ` · ${count} ${count === 1 ? "filter" : "filters"}` : ""}
          <ChevronDown aria-hidden strokeWidth={1.5} className={cn("transition-transform", viewOpen && "rotate-180")} />
        </Button>
        <div
          id="page-view-controls"
          role="group"
          aria-label="Page controls"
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
          {typeof account === "string" ? (
            <Button variant="secondary">
              {account} <ChevronDown aria-hidden strokeWidth={1.5} />
            </Button>
          ) : (
            account
          )}
          {account ? <span aria-hidden className="toolbar-divider" /> : null}
          {/* Before the first trade there is nothing to filter: Filters and Date range aren't shown (3R-iv). */}
          {soon && period ? (
            <>
              <span className="type-label inline-flex h-8 items-center px-2 text-muted-foreground">{period}</span>
              <span aria-hidden className="toolbar-divider" />
            </>
          ) : null}
          {controls ? (
            <>
              {controls}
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
                  <PopoverContent align="start" collisionPadding={{ left: 264, right: 16 }} className="w-[680px] max-w-[calc(100vw-2rem)] p-0">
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
          {viewMode === undefined ? <ViewModeSwitch /> : viewMode}
        </div>
      </div>
      {chips ?? null}
      {count && !controls ? (
        <ul className="flex flex-wrap gap-2" aria-label="Active filters">
          {filters.selected.map((key) => (
            <li key={key}>
              <span className="type-label inline-flex h-7 items-center gap-1 rounded-sm bg-raised pr-1 pl-2.5">
                {chipLabel(key)}
                <Button variant="ghost" size="icon-xs" aria-label={`Remove filter ${chipLabel(key)}`} onClick={() => filters.remove(key)}>
                  <X aria-hidden strokeWidth={1.5} />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {actions}
    </div>
  );
}

/**
 * The page's sidebar icon in a raised tile, so a page has a mark of its own beside its name. Takes the
 * icon as an element (a server page can't pass a component to this client one).
 */
function PageIcon({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-surface text-foreground shadow-card print:hidden [&>svg]:size-5 [&>svg]:stroke-[1.5]">
      {children}
    </span>
  );
}
