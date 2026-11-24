"use client";

import { CalendarDays, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { FilterPanel, type FilterCategory } from "@/components/filter-panel";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { chipLabel, useFilters } from "@/lib/filters";

export interface PageHeaderProps {
  readonly breadcrumb: string;
  readonly title: string;
  /** A slogan in its one home (master-plan §3), e.g. the Dashboard's. */
  readonly slogan?: string;
  readonly filterCategories?: readonly FilterCategory[];
  /** Filters and Date range shown but disabled: nothing to filter before the first trade. */
  readonly soon?: boolean;
  /** Opens the Filters panel on load (the lab's `?filters=open`). */
  readonly filtersOpen?: boolean;
  readonly dateRange: string;
  readonly account: ReactNode;
  /** Replaces the default unit switch, e.g. one that knows the selection's currency. */
  readonly viewMode?: ReactNode;
  /** Under the controls on the right, e.g. the Start my day button. */
  readonly actions?: ReactNode;
}

/**
 * design-direction §2.1: breadcrumb over the page title; on the right Filters (a chip with the
 * count and a clear ✕), Date range, Account selector and the view-mode switch. Active filters show
 * as removable chips under the header.
 */
export function PageHeader({ breadcrumb, title, slogan, filterCategories = [], soon = false, filtersOpen, dateRange, account, viewMode, actions }: PageHeaderProps) {
  const filters = useFilters();
  const [open, setOpen] = useState(filtersOpen ?? false);
  const count = filters.selected.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">{breadcrumb}</p>
          <h1 className="type-page-title">{title}</h1>
          {slogan ? <p className="type-label text-muted-foreground">{slogan}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {soon ? (
            <>
              <Button variant="secondary" disabled>
                <SlidersHorizontal aria-hidden strokeWidth={1.5} />
                Filters
                <SoonMark />
              </Button>
              <Button variant="secondary" disabled>
                <CalendarDays aria-hidden strokeWidth={1.5} /> {dateRange}
                <SoonMark />
              </Button>
            </>
          ) : (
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
          {viewMode ?? <ViewModeSwitch />}
        </div>
      </div>
      {count ? (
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

/** "Soon" on a control that waits for trades; screen readers hear "(coming soon)". */
function SoonMark() {
  return (
    <>
      <span aria-hidden className="type-micro ml-1 font-normal">
        Soon
      </span>
      <span className="sr-only">(coming soon)</span>
    </>
  );
}
