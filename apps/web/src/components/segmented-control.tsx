"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  readonly value: T;
  /** Visible content: short text or an icon. */
  readonly label: ReactNode;
  /** Spoken name when the label is a symbol or an icon. */
  readonly ariaLabel?: string;
  /** Shown but can't be chosen; arrow keys skip it. */
  readonly disabled?: boolean;
  /** Why it is disabled, shown on hover. */
  readonly reason?: string;
}

export interface SegmentedControlProps<T extends string> {
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onValueChange: (value: T) => void;
  /** Names the group for assistive technology. */
  readonly label: string;
  readonly className?: string;
  /** "sm": a 28px control with 12px labels, for chart toolbars (Ikram, 10 Dec 2026). */
  readonly size?: "default" | "sm";
}

/**
 * One-of-many switch. A radio group: Tab reaches the selected segment, arrow keys move and
 * select, Home and End jump to the ends. The selected segment is raised, not gold: gold is
 * kept for the primary action, active navigation and focus.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  label,
  className,
  size = "default",
}: SegmentedControlProps<T>) {
  const group = useRef<HTMLDivElement>(null);

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1;
    const step = (from: number, dir: 1 | -1) => {
      let i = from;
      for (let n = 0; n < options.length; n++) {
        i = (i + dir + options.length) % options.length;
        if (!options[i]!.disabled) return i;
      }
      return from;
    };
    const first = options.findIndex((o) => !o.disabled);
    const final = options.length - 1 - [...options].reverse().findIndex((o) => !o.disabled);
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? step(index, 1)
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? step(index, -1)
          : event.key === "Home"
            ? first
            : event.key === "End"
              ? final
              : null;
    void last;
    if (next === null) return;
    event.preventDefault();
    onValueChange(options[next]!.value);
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  }

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex items-center gap-0.5 rounded-md bg-raised p-0.5", size === "sm" ? "h-7" : "h-8", className)}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        const button = (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.ariaLabel}
            disabled={option.disabled}
            aria-disabled={option.disabled || undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => !option.disabled && onValueChange(option.value)}
            onKeyDown={(event) => move(event, index)}
            className={cn(
              "inline-flex items-center justify-center rounded-sm outline-none pointer-coarse:min-w-11 transition-colors duration-(--duration-ui)",
              size === "sm" ? "h-6 min-w-7 px-2 text-xs" : "h-7 min-w-8 px-2.5 text-sm",
              "focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
              selected ? "segment-active" : option.disabled ? "cursor-not-allowed text-muted-foreground opacity-50" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
        if (!option.disabled || !option.reason) return button;
        // A disabled button gets no pointer events, so the tooltip sits on a wrapper.
        return (
          <Tooltip key={option.value}>
            <TooltipTrigger render={<span className="inline-flex" />}>{button}</TooltipTrigger>
            <TooltipContent>{option.reason}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
