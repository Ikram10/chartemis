"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export interface FilterCategory {
  readonly id: string;
  readonly label: string;
  readonly groups: readonly { readonly label: string; readonly options: readonly string[] }[];
}

export interface FilterPanelProps {
  readonly categories: readonly FilterCategory[];
  readonly defaultSelected?: readonly string[];
  readonly className?: string;
}

/**
 * Global filters: category list on the left, options on the right (design-direction §2.2).
 * The category list is a vertical tab list; arrow keys move between categories.
 */
export function FilterPanel({ categories, defaultSelected = [], className }: FilterPanelProps) {
  const [active, setActive] = useState(categories[0]?.id ?? "");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(defaultSelected));
  const current = categories.find((c) => c.id === active) ?? categories[0];
  if (!current) return null;

  const countIn = (category: FilterCategory) =>
    category.groups.reduce((n, g) => n + g.options.filter((o) => selected.has(`${g.label}:${o}`)).length, 0);

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const delta = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const next = categories[(index + delta + categories.length) % categories.length]!;
    setActive(next.id);
    document.getElementById(`filter-tab-${next.id}`)?.focus();
  }

  return (
    <div className={cn("grid grid-cols-[180px_1fr] overflow-hidden rounded-lg bg-popover shadow-pop", className)}>
      <div role="tablist" aria-orientation="vertical" aria-label="Filter categories" className="flex flex-col gap-0.5 bg-surface p-2">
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
                "type-body flex h-9 items-center justify-between rounded-md px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
        className="grid max-h-72 grid-cols-2 content-start gap-x-8 gap-y-5 overflow-y-auto p-5"
      >
        {current.groups.map((group) => (
          <fieldset key={group.label} className="flex flex-col gap-2">
            <legend className="type-micro mb-2 text-muted-foreground">{group.label}</legend>
            {group.options.map((option) => {
              const key = `${group.label}:${option}`;
              return (
                <label key={key} className="type-body flex items-center gap-2">
                  <Checkbox
                    checked={selected.has(key)}
                    onCheckedChange={(checked) =>
                      setSelected((previous) => {
                        const next = new Set(previous);
                        if (checked) next.add(key);
                        else next.delete(key);
                        return next;
                      })
                    }
                  />
                  {option}
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>
      <div className="col-span-2 flex h-14 items-center justify-between border-t border-border bg-surface px-3">
        <Button variant="ghost" onClick={() => setSelected(new Set())}>
          Reset all
        </Button>
        <div className="flex gap-2">
          <Button variant="outline">Cancel</Button>
          <Button>Apply filters</Button>
        </div>
      </div>
    </div>
  );
}
