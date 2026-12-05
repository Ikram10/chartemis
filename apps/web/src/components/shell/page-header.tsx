"use client";

import { CalendarDays, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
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
export function PageHeader({ breadcrumb, title, filterCategories = [], soon = false, filtersOpen, dateRange, period, account, viewMode, actions, controls, chips }: PageHeaderProps) {
  const filters = useFilters();
  const [open, setOpen] = useState(filtersOpen ?? false);
  const count = filters.selected.length;
  // On a phone the controls fold behind one View button, so the page starts near the top (V1.1 P0-8).
  const [viewOpen, setViewOpen] = useState(false);
  const viewButton = useRef<HTMLButtonElement>(null);
  const mode = useViewMode((s) => s.mode);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          {breadcrumb ? <p className="type-label text-muted-foreground">{breadcrumb}</p> : null}
          <h1 className="type-page-title">{title}</h1>
          {/* On a printed page the controls are hidden, so the period they set is written out (5F). */}
          {period || dateRange ? <p className="type-label hidden text-muted-foreground print:block">{period || dateRange}</p> : null}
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
          className={cn("flex flex-wrap items-center gap-2 print:hidden", !viewOpen && "max-sm:hidden")}
          // Esc folds the controls away again, back on the View button (a popover inside closes first).
          onKeyDown={(e) => {
            if (e.key !== "Escape" || !viewOpen || e.defaultPrevented) return;
            setViewOpen(false);
            viewButton.current?.focus();
          }}
        >
          {/* Before the first trade there is nothing to filter: Filters and Date range aren't shown (3R-iv). */}
          {soon && period ? (
            <span className="type-label px-1 text-muted-foreground">{period}</span>
          ) : null}
          {controls ?? null}
          {soon || controls ? null : (
            <>
          <span className="inline-flex h-8 items-center rounded-md bg-secondary">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger render={<Button variant="secondary" className={count ? "rounded-r-none" : undefined} />}>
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
          <Button variant="secondary">
            <CalendarDays aria-hidden strokeWidth={1.5} /> {dateRange} <ChevronDown aria-hidden strokeWidth={1.5} />
          </Button>
            </>
          )}
          {typeof account === "string" ? (
            <Button variant="secondary">
              {account} <ChevronDown aria-hidden strokeWidth={1.5} />
            </Button>
          ) : (
            account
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
