"use client";

import { CalendarDays, ChevronDown, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { FilterPanel, type FilterCategory } from "@/components/filter-panel";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ViewModeSwitch } from "@/components/view-mode-switch";

export interface PageHeaderProps {
  readonly breadcrumb: string;
  readonly title: string;
  /** A slogan in its one home (master-plan §3), e.g. the Dashboard's. */
  readonly slogan?: string;
  readonly filterCategories: readonly FilterCategory[];
  /** Opens the Filters panel on load (the lab's `?filters=open`). */
  readonly filtersOpen?: boolean;
  readonly dateRange: string;
  readonly account: string;
  /** Under the controls on the right, e.g. the Start my day button. */
  readonly actions?: ReactNode;
}

/**
 * design-direction §2.1: breadcrumb over the page title; on the right Filters, Date range,
 * Account selector and the view-mode switch.
 */
export function PageHeader({ breadcrumb, title, slogan, filterCategories, filtersOpen, dateRange, account, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">{breadcrumb}</p>
          <h1 className="type-page-title">{title}</h1>
          {slogan ? <p className="type-label text-muted-foreground">{slogan}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Popover defaultOpen={filtersOpen}>
            <PopoverTrigger render={<Button variant="secondary" />}>
              <SlidersHorizontal aria-hidden strokeWidth={1.5} /> Filters <ChevronDown aria-hidden strokeWidth={1.5} />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[640px] max-w-[calc(100vw-2rem)] p-0">
              <FilterPanel categories={filterCategories} />
            </PopoverContent>
          </Popover>
          <Button variant="secondary">
            <CalendarDays aria-hidden strokeWidth={1.5} /> {dateRange} <ChevronDown aria-hidden strokeWidth={1.5} />
          </Button>
          <Button variant="secondary">
            {account} <ChevronDown aria-hidden strokeWidth={1.5} />
          </Button>
          <ViewModeSwitch />
        </div>
      </div>
      {actions}
    </div>
  );
}
