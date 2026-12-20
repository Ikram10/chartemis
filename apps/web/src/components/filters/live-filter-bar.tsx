"use client";

import type { Route } from "next";
import { CalendarDays, Check, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { FilterPanel, type FilterCategory, type FilterSelection } from "@/components/filter-panel";
import { useReportHeaderSummary } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  chipLabel,
  dateRangeFromParams,
  FILTER_PARAMS,
  keysFromParams,
  paramsFromKeys,
  paramsWithRange,
  rangeKey,
  RANGE_PRESETS,
  type RangePreset,
  type SpecCategory,
} from "@/lib/analytics/filter-params";
import { cn } from "@/lib/utils";
import { SavedViews } from "./saved-views";

type SavedViewsProps = Parameters<typeof SavedViews>[0];

/** The panel's categories from the spec: groups keyed by id (never by your labels), options by label. */
export const panelCategories = (spec: readonly SpecCategory[]): FilterCategory[] =>
  spec.map((c) => ({
    id: c.id,
    label: c.label,
    groups: c.groups.map((g) => ({ id: g.id, label: g.label, options: g.options?.map((o) => o.label), range: g.range, note: g.note, single: g.single })),
  }));

/**
 * Navigate to the same page with new params, without scrolling or a history entry per click. `then`
 * runs once the new page has rendered (focus that would otherwise fall to the body).
 */
function useNavigate() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const after = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (pending || !after.current) return;
    const run = after.current;
    after.current = null;
    run();
  }, [pending]);
  const go = (params: URLSearchParams, then?: () => void) => {
    const q = params.toString();
    after.current = then ?? null;
    start(() => router.replace(`${pathname}${q ? `?${q}` : ""}` as Route, { scroll: false }));
  };
  return { go, pending };
}

/** A draft selection the panel edits until Apply (a range typed digit by digit never reloads the page). */
export function useDraft(initial: readonly string[]): FilterSelection & { reset: (keys: readonly string[]) => void } {
  const [selected, setSelected] = useState<readonly string[]>(initial);
  return {
    selected,
    toggle: (key, on) => setSelected((s) => (on ? [...s.filter((k) => k !== key), key] : s.filter((k) => k !== key))),
    setBound: (group, bound, value) =>
      setSelected((s) => {
        const prefix = rangeKey(group, bound, "");
        const rest = s.filter((k) => !k.startsWith(prefix));
        return value.trim() === "" ? rest : [...rest, rangeKey(group, bound, value.trim())];
      }),
    clear: () => setSelected([]),
    reset: (keys) => setSelected(keys),
  };
}

const FILTERS_TRIGGER = "live-filters-trigger";
const focusFilters = () => document.getElementById(FILTERS_TRIGGER)?.focus();

export interface LiveFilterBarProps {
  readonly spec: readonly SpecCategory[];
  /** Today in the user's zone, for the presets. */
  readonly today: string;
  /** The page's default range (no param). */
  readonly defaultRange?: Exclude<RangePreset, "custom">;
  /** Hide the Date range (a page that picks its own period, the Calendar). */
  readonly noRange?: boolean;
  /** Saved views for this screen (V1.1 P1-11); absent where views aren't offered. */
  readonly views?: SavedViewsProps;
}

/**
 * The live Filters and Date range (Phase 5A, design-direction §2.1): both kept in the URL, so the
 * server works the figures out, a view can be shared and Back works. The Filters panel edits a draft
 * applied with "Apply filters"; Cancel drops it.
 */
export function LiveFilterBar({ spec, today, defaultRange = "all", noRange = false, views }: LiveFilterBarProps) {
  const params = useSearchParams();
  const { go, pending } = useNavigate();
  const keys = useMemo(() => keysFromParams(params, spec), [params, spec]);
  const categories = useMemo(() => panelCategories(spec), [spec]);
  const draft = useDraft(keys);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const range = dateRangeFromParams(params, today, defaultRange);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [from, setFrom] = useState(range.from ?? "");
  const [to, setTo] = useState(range.to ?? "");
  const count = keys.length;
  useReportHeaderSummary(noRange ? undefined : range.label, count);

  const openFilters = (open: boolean) => {
    if (open) draft.reset(keys);
    setFiltersOpen(open);
  };
  const apply = () => {
    go(paramsFromKeys(draft.selected, spec, params));
    setFiltersOpen(false);
  };
  const pickRange = (preset: RangePreset, f?: string, t?: string) => {
    go(paramsWithRange(params, { preset, from: f, to: t }, defaultRange));
    setRangeOpen(false);
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-0.5 transition-opacity", pending && "opacity-60")} aria-busy={pending || undefined}>
      {noRange ? null : (
      <Popover
        open={rangeOpen}
        onOpenChange={(open) => {
          if (open) {
            setFrom(range.from ?? "");
            setTo(range.to ?? "");
          }
          setRangeOpen(open);
        }}
      >
        <PopoverTrigger render={<Button variant="secondary" data-changed={range.preset === "all" ? undefined : ""} />}>
          <CalendarDays aria-hidden strokeWidth={1.5} /> {range.label} <ChevronDown aria-hidden strokeWidth={1.5} />
        </PopoverTrigger>
        <PopoverContent align="end" className="flex w-72 flex-col gap-3 p-3">
          <div role="group" aria-label="Date range" className="flex flex-col gap-0.5">
            {RANGE_PRESETS.map((p) => {
              const active = range.preset === p.id;
              return (
                <Button key={p.id} variant="ghost" aria-pressed={active} className="justify-start" onClick={() => pickRange(p.id)}>
                  {/* The active preset is marked by a tick, not a fill: the popover is already the raised colour. */}
                  <Check aria-hidden strokeWidth={2} className={cn("text-foreground", !active && "invisible")} />
                  {p.label}
                </Button>
              );
            })}
          </div>
          <form
            className="flex flex-col gap-2 border-t border-border pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (from || to) pickRange("custom", from || undefined, to || undefined);
            }}
          >
            <p className="type-micro text-muted-foreground">Custom range</p>
            <div className="flex items-center gap-2">
              <Input type="date" aria-label="Start date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
              <Input type="date" aria-label="End date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            </div>
            <Button type="submit" disabled={!from && !to}>
              Apply range
            </Button>
          </form>
        </PopoverContent>
      </Popover>
      )}
      {noRange ? null : <span aria-hidden className="toolbar-divider" />}
      <span className="inline-flex h-8 items-center rounded-md">
        <Popover open={filtersOpen} onOpenChange={openFilters}>
          <PopoverTrigger id={FILTERS_TRIGGER} render={<Button variant="secondary" data-changed={count ? "" : undefined} className={count ? "rounded-r-none" : undefined} />}>
            <SlidersHorizontal aria-hidden strokeWidth={1.5} />
            {count ? `${count} ${count === 1 ? "filter" : "filters"}` : "Filters"}
            <ChevronDown aria-hidden strokeWidth={1.5} />
          </PopoverTrigger>
          <PopoverContent align="start" collisionPadding={16} className="w-[680px] max-w-[calc(100vw-2rem)] p-0">
            <FilterPanel categories={categories} selection={draft} onClose={() => setFiltersOpen(false)} onApply={apply} />
          </PopoverContent>
        </Popover>
        {count ? (
          <Button variant="secondary" size="icon-sm" className="mr-0.5" aria-label="Clear all filters" onClick={() => go(paramsFromKeys([], spec, params), focusFilters)}>
            <X aria-hidden strokeWidth={1.5} />
          </Button>
        ) : null}
      </span>
      {views ? <SavedViews {...views} /> : null}
    </div>
  );
}

/** The active filters as removable chips under the header. Removing one moves focus to its neighbour. */
export function LiveFilterChips({
  spec,
  chipClassName,
  chipButtonClassName,
}: {
  readonly spec: readonly SpecCategory[];
  readonly chipClassName?: string;
  readonly chipButtonClassName?: string;
}) {
  const params = useSearchParams();
  const { go } = useNavigate();
  const keys = keysFromParams(params, spec);
  if (!keys.length) return null;
  const remove = (index: number) => {
    const rest = keys.filter((_, i) => i !== index);
    const next = rest[Math.min(index, rest.length - 1)];
    go(paramsFromKeys(rest, spec, params), () => {
      const target = next ? document.querySelector<HTMLButtonElement>(`[data-chip="${CSS.escape(next)}"]`) : null;
      if (target) target.focus();
      else focusFilters();
    });
  };
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Active filters">
      {keys.map((key, i) => {
        const label = chipLabel(key, spec);
        return (
          <li key={key}>
            <span className={cn("type-label inline-flex h-7 items-center gap-1 rounded-sm bg-raised pr-1 pl-2.5 max-sm:min-h-10", chipClassName)}>
              {label}
              <Button variant="ghost" size="icon-xs" className={cn("shrink-0 max-sm:size-9", chipButtonClassName)} data-chip={key} aria-label={`Remove filter ${label}`} onClick={() => remove(i)}>
                <X aria-hidden strokeWidth={1.5} />
              </Button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** "Clear filters" for the no-match state: removes every filter, keeps the date range. */
export function ClearFiltersButton() {
  const params = useSearchParams();
  const { go } = useNavigate();
  return (
    <Button
      variant="outline"
      onClick={() => {
        const out = new URLSearchParams(params);
        for (const name of FILTER_PARAMS) out.delete(name);
        go(out, focusFilters);
      }}
    >
      Clear filters
    </Button>
  );
}

/** The bar before the spec has loaded: the same buttons, inert. */
export function FilterBarPlaceholder({ label = "All time" }: { readonly label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-0.5" aria-hidden>
      <Button variant="secondary" disabled tabIndex={-1}>
        <CalendarDays strokeWidth={1.5} /> {label} <ChevronDown strokeWidth={1.5} />
      </Button>
      <span className="toolbar-divider" />
      <Button variant="secondary" disabled tabIndex={-1}>
        <SlidersHorizontal strokeWidth={1.5} /> Filters <ChevronDown strokeWidth={1.5} />
      </Button>
    </div>
  );
}

/** Before the first trade there is nothing to filter (3R-iv): the period as plain text, no Filters or picker. */
export const NoTradesPeriod = () => (
  <span className="type-label inline-flex h-8 items-center gap-1.5 px-1 text-muted-foreground">
    <CalendarDays aria-hidden strokeWidth={1.5} className="size-4" /> All time
  </span>
);
