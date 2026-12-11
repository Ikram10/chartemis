"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { boundKey } from "@/lib/filters";
import { cn } from "@/lib/utils";

export interface FilterGroup {
  /** The group's key in the selection; its label when absent (the lab). Labels can collide (yours), ids can't. */
  readonly id?: string;
  readonly label: string;
  /** Checkbox options. */
  readonly options?: readonly string[];
  /** A from/to range instead of options; `unit` is shown after the inputs. */
  readonly range?: { readonly unit?: string };
  /** Shown when the group has nothing to pick yet, e.g. "Available in Phase 5". */
  readonly note?: string;
  /** One option at most: picking one clears the others (yes/no pairs, pick-one tag categories). */
  readonly single?: boolean;
}

export interface FilterCategory {
  readonly id: string;
  readonly label: string;
  readonly groups: readonly FilterGroup[];
}

/** A shared selection (the filter store), or none for a self-contained panel. */
export interface FilterSelection {
  readonly selected: readonly string[];
  toggle: (key: string, on: boolean) => void;
  setBound: (group: string, bound: "min" | "max", value: string) => void;
  clear: () => void;
}

export interface FilterPanelProps {
  readonly categories: readonly FilterCategory[];
  /** Initial picks when the panel keeps its own selection. */
  readonly defaultSelected?: readonly string[];
  /** Drives the panel from a shared selection instead (the page header's filter store). */
  readonly selection?: FilterSelection;
  readonly onClose?: () => void;
  /** "Apply filters" when the selection is a draft (the live URL filters); otherwise it just closes. */
  readonly onApply?: () => void;
  readonly className?: string;
}

function useLocalSelection(initial: readonly string[]): FilterSelection {
  const [selected, setSelected] = useState<readonly string[]>(initial);
  return {
    selected,
    toggle: (key, on) => setSelected((s) => (on ? [...s.filter((k) => k !== key), key] : s.filter((k) => k !== key))),
    setBound: (group, bound, value) =>
      setSelected((s) => {
        const prefix = boundKey(group, bound, "");
        const rest = s.filter((k) => !k.startsWith(prefix));
        return value.trim() === "" ? rest : [...rest, boundKey(group, bound, value.trim())];
      }),
    clear: () => setSelected([]),
  };
}

const boundOf = (selected: readonly string[], group: string, bound: "min" | "max") => {
  const prefix = boundKey(group, bound, "");
  return selected.find((k) => k.startsWith(prefix))?.slice(prefix.length) ?? "";
};

/**
 * Global filters: category list on the left, options on the right (design-direction §2.2).
 * The category list is a vertical tab list; arrow keys move between categories.
 */
export function FilterPanel({ categories, defaultSelected = [], selection, onClose, onApply, className }: FilterPanelProps) {
  const [active, setActive] = useState(categories[0]?.id ?? "");
  const local = useLocalSelection(defaultSelected);
  const { selected, toggle, setBound, clear } = selection ?? local;
  const current = categories.find((c) => c.id === active) ?? categories[0];
  if (!current) return null;

  const keyOf = (g: FilterGroup) => g.id ?? g.label;
  const countIn = (category: FilterCategory) =>
    category.groups.reduce(
      (n, g) =>
        n +
        (g.options ?? []).filter((o) => selected.includes(`${keyOf(g)}:${o}`)).length +
        (g.range ? [boundOf(selected, keyOf(g), "min"), boundOf(selected, keyOf(g), "max")].filter(Boolean).length : 0),
      0,
    );
  const pick = (g: FilterGroup, option: string, on: boolean) => {
    if (on && g.single) for (const other of g.options ?? []) if (other !== option) toggle(`${keyOf(g)}:${other}`, false);
    toggle(`${keyOf(g)}:${option}`, on);
  };

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = event.key === "Home" ? 0 : event.key === "End" ? categories.length - 1 : null;
    const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0 && target === null) return;
    event.preventDefault();
    const next = categories[target ?? (index + delta + categories.length) % categories.length]!;
    setActive(next.id);
    document.getElementById(`filter-tab-${next.id}`)?.focus();
  }

  return (
    <div className={cn("grid grid-cols-1 overflow-hidden rounded-lg bg-popover shadow-pop sm:grid-cols-[180px_1fr]", className)}>
      <div role="tablist" aria-label="Filter categories" className="flex gap-1 overflow-x-auto border-b border-border bg-surface p-2 [scrollbar-width:thin] sm:flex-col sm:gap-0.5 sm:overflow-visible sm:border-b-0">
        {categories.map((category, index) => {
          const isActive = category.id === current.id;
          const count = countIn(category);
          return (
            <button
              key={category.id}
              id={`filter-tab-${category.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls="filter-options"
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActive(category.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "type-body flex h-9 shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-md px-3 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid max-sm:min-h-10",
                isActive ? "bg-raised text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {category.label}
              {count > 0 ? <span className="type-label tabular-nums">{count}</span> : null}
            </button>
          );
        })}
      </div>
      <div
        id="filter-options"
        role="tabpanel"
        aria-labelledby={`filter-tab-${current.id}`}
        tabIndex={0}
        className="grid max-h-[55dvh] grid-cols-1 content-start gap-x-8 gap-y-5 overflow-y-auto p-4 outline-none [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid sm:max-h-[360px] sm:grid-cols-2 sm:p-5"
      >
        {current.groups.map((group) => (
          <fieldset key={group.label} className="flex flex-col gap-2">
            <legend className="type-micro mb-2 text-muted-foreground">{group.label}</legend>
            {group.note && !group.options?.length && !group.range ? (
              <p className="type-label text-muted-foreground">{group.note}</p>
            ) : null}
            {group.range ? (
              <div className="flex flex-wrap items-center gap-2">
                {(["min", "max"] as const).map((bound) => (
                  <Input
                    key={bound}
                    inputMode="decimal"
                    aria-label={`${group.label} ${bound === "min" ? "from" : "to"}`}
                    placeholder={bound === "min" ? "From" : "To"}
                    value={boundOf(selected, keyOf(group), bound)}
                    onChange={(event) => setBound(keyOf(group), bound, event.target.value)}
                    className="h-8 w-24 min-w-0 max-sm:h-10 max-sm:flex-1"
                  />
                ))}
                {group.range.unit ? <span className="type-label text-muted-foreground">{group.range.unit}</span> : null}
              </div>
            ) : null}
            {(group.options ?? []).map((option) => {
              const key = `${keyOf(group)}:${option}`;
              return (
                <label key={key} className="type-body flex items-center gap-2 max-sm:min-h-10">
                  <Checkbox checked={selected.includes(key)} onCheckedChange={(checked) => pick(group, option, checked)} />
                  {option}
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-3 py-2 sm:col-span-2">
        <Button variant="ghost" onClick={clear}>
          Reset all
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onApply ?? onClose}>Apply filters</Button>
        </div>
      </div>
    </div>
  );
}
