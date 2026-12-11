"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Compact keyboard keycap badges for use inside the ⌘K / ? command palette and local ? shortcut
 * sheets (Decision D4: working canvas stays free of keycaps, while help dialogs display them).
 */
export function KeyCaps({ keys, className }: { keys: string; className?: string }) {
  const parts = keys.trim().split(/\s+/).filter(Boolean);
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      {parts.map((part, i) => (
        <kbd
          key={`${part}-${i}`}
          className="inline-flex min-w-5 items-center justify-center rounded border border-border bg-raised px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium text-foreground"
        >
          {part}
        </kbd>
      ))}
    </span>
  );
}

/** Local keyboard shortcut reference dialog opened via `?` or the header `?` button on Grade & Backtest (P1-1 / D4). */
export function ShortcutSheet({
  open,
  onOpenChange,
  title,
  description = "Shortcuts work whenever your cursor is not inside a text field.",
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  items: readonly (readonly [string, string])[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col divide-y divide-border/70">
          {items.map(([keys, label]) => (
            <div key={`${keys}-${label}`} className="flex items-center justify-between gap-4 py-2">
              <dt className="type-body text-foreground">{label}</dt>
              <dd>
                <KeyCaps keys={keys} />
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
