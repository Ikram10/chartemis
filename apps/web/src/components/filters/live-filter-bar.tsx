"use client";

import type { Route } from "next";
import { CalendarDays, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { FilterPanel, type FilterCategory, type FilterSelection } from "@/components/filter-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  chipLabel,
  dateRangeFromParams,
  keysFromParams,
  paramsFromKeys,
  paramsWithRange,
  rangeKey,
  RANGE_PRESETS,
  type RangePreset,
  type SpecCategory,
} from "@/lib/analytics/filter-params";
import { cn } from "@/lib/utils";

/** The panel's categories (option labels only) from the spec. */
const panelCategories = (spec: readonly SpecCategory[]): FilterCategory[] =>
  spec.map((c) => ({ id: c.id, label: c.label, groups: c.groups.map((g) => ({ label: g.label, options: g.options?.map((o) => o.label), range: g.range, note: g.note })) }));

/** Navigate to the same page with new params, without scrolling or a history entry per click. */
function useNavigate() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const go = (params: URLSearchParams) => {
    const q = params.toString();
    start(() => router.replace(`${pathname}${q ? `?${q}` : ""}` as Route, { scroll: false }));
  };
  return { go, pending };
}

/** A draft selection the panel edits until Apply (a range typed digit by digit never reloads the page). */
function useDraft(initial: readonly string[]): FilterSelection & { reset: (keys: readonly string[]) => void } {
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

export interface LiveFilterBarProps {
  readonly spec: readonly SpecCategory[];
  /** Today in the user's zone, for the presets. */
  readonly today: string;
  /** The page's default range (no param). */
  readonly defaultRange?: Exclude<RangePreset, "custom">;
}

/**
 * The live Filters and Date range (Phase 5A, design-direction §2.1): both kept in the URL, so the
 * server works the figures out, a view can be shared and Back works. The Filters panel edits a draft
 * applied with "Apply filters"; Cancel drops it.
 */
export function LiveFilterBar({ spec, today, defaultRange = "all" }: LiveFilterBarProps) {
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
    <div className={cn("flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")} aria-busy={pending || undefined}>
      <span className="inline-flex h-8 items-center rounded-md bg-secondary">
        <Popover open={filtersOpen} onOpenChange={openFilters}>
          <PopoverTrigger render={<Button variant="secondary" className={count ? "rounded-r-none" : undefined} />}>
            <SlidersHorizontal aria-hidden strokeWidth={1.5} />
            {count ? `${count} ${count === 1 ? "filter" : "filters"}` : "Filters"}
            <ChevronDown aria-hidden strokeWidth={1.5} />
          </PopoverTrigger>
          <PopoverContent align="start" collisionPadding={{ left: 264, right: 16 }} className="w-[680px] max-w-[calc(100vw-2rem)] p-0">
            <FilterPanel
              categories={categories}
              selection={draft}
              onClose={() => setFiltersOpen(false)}
              onApply={apply}
            />
          </PopoverContent>
        </Popover>
        {count ? (
          <Button variant="secondary" size="icon-sm" className="mr-0.5" aria-label="Clear all filters" onClick={() => go(paramsFromKeys([], spec, params))}>
            <X aria-hidden strokeWidth={1.5} />
          </Button>
        ) : null}
      </span>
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
        <PopoverTrigger render={<Button variant="secondary" />}>
          <CalendarDays aria-hidden strokeWidth={1.5} /> {range.label} <ChevronDown aria-hidden strokeWidth={1.5} />
        </PopoverTrigger>
        <PopoverContent align="end" className="flex w-72 flex-col gap-3 p-3">
          <div role="group" aria-label="Date range" className="flex flex-col gap-0.5">
            {RANGE_PRESETS.map((p) => (
              <Button key={p.id} variant="ghost" aria-pressed={range.preset === p.id} className={cn("justify-start", range.preset === p.id && "bg-raised")} onClick={() => pickRange(p.id)}>
                {p.label}
              </Button>
            ))}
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
              <Input type="date" aria-label="Start date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-8" />
              <Input type="date" aria-label="End date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-8" />
            </div>
            <Button type="submit" disabled={!from && !to}>
              Apply range
            </Button>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** The active filters as removable chips under the header. */
export function LiveFilterChips({ spec }: { readonly spec: readonly SpecCategory[] }) {
  const params = useSearchParams();
  const { go } = useNavigate();
  const keys = keysFromParams(params, spec);
  if (!keys.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Active filters">
      {keys.map((key) => (
        <li key={key}>
          <span className="type-label inline-flex h-7 items-center gap-1 rounded-sm bg-raised pr-1 pl-2.5">
            {chipLabel(key)}
            <Button variant="ghost" size="icon-xs" aria-label={`Remove filter ${chipLabel(key)}`} onClick={() => go(paramsFromKeys(keys.filter((k) => k !== key), spec, params))}>
              <X aria-hidden strokeWidth={1.5} />
            </Button>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The bar before the spec has loaded: the same buttons, inert. */
export function FilterBarPlaceholder({ label = "All time" }: { readonly label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-hidden>
      <Button variant="secondary" disabled tabIndex={-1}>
        <SlidersHorizontal strokeWidth={1.5} /> Filters <ChevronDown strokeWidth={1.5} />
      </Button>
      <Button variant="secondary" disabled tabIndex={-1}>
        <CalendarDays strokeWidth={1.5} /> {label} <ChevronDown strokeWidth={1.5} />
      </Button>
    </div>
  );
}
