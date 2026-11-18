"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { MASK, unitFor, useViewMode, type Amount } from "@/lib/view-mode";
import { roundTo } from "@/lib/format";
import { inMode } from "@/lab/trades-data";

const TONE = (r: number) => (r > 0.1 ? "text-laurel" : r < -0.1 ? "text-terracotta" : "text-muted-foreground");

/**
 * An amount in the view mode, coloured by net R (sign always shown). `muted` greys it for a low
 * sample (design-direction §4): no win/loss colour, the sign stays.
 */
export function AmountText({ amount, className, signed = true, muted = false }: { amount: Amount; className?: string; signed?: boolean; muted?: boolean }) {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode, { signed });
  return (
    <span className={cn("tabular-nums", unit.masked ? undefined : muted ? "text-muted-foreground" : TONE(amount.r), className)}>{unit.full(inMode(amount, mode))}</span>
  );
}

/** A signed R figure (expectancy, realized R): sign and colour; masked in privacy; greyed when muted. */
export function SignedRText({ value, className, muted = false }: { value: number; className?: string; muted?: boolean }) {
  const mode = useViewMode((s) => s.mode);
  if (mode === "privacy") return <span className={cn("tabular-nums", className)}>{MASK}</span>;
  return <span className={cn("tabular-nums", muted ? "text-muted-foreground" : TONE(value), className)}>{signedR(value)}</span>;
}

/** "Net result" in R, $ and %; "Gross pips" in pips mode, where every figure is before costs. */
export function useNetLabel() {
  const mode = useViewMode((s) => s.mode);
  return (net: string, gross = "Gross pips") => (mode === "pips" ? gross : net);
}

/** A ratio or percentage: R-based, the same in every mode; masked in privacy. */
export function PlainText({ children, className }: { children: string; className?: string }) {
  const mode = useViewMode((s) => s.mode);
  return <span className={cn("tabular-nums", className)}>{mode === "privacy" ? MASK : children}</span>;
}

export const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v)}%`);
/** A signed percentage with the typographic minus, one decimal. */
export const signedPct = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(roundTo(v, 1)).toFixed(1)}%`);
export const ratio = (v: number | null) => (v === null ? "—" : roundTo(v, 2).toFixed(2));
export const signedR = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(roundTo(v, 2)).toFixed(2)}R`;
export function duration(minutes: number | null): string {
  if (minutes === null) return "—";
  const m = Math.round(minutes);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}

/** A labelled figure with an optional (i) definition, as in TradeZella's KPI grids. */
export function Figure({ label, definition, children, href }: { label: string; definition?: string; children: ReactNode; href?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label flex items-center gap-1 text-muted-foreground">
        {label}
        {definition ? (
          <Tooltip>
            <TooltipTrigger aria-label={`About ${label}`} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Info aria-hidden strokeWidth={1.5} className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent className="max-w-64">{definition}</TooltipContent>
          </Tooltip>
        ) : null}
      </dt>
      <dd className="text-base font-semibold">
        {href ? (
          <Link href={href} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            {children}
          </Link>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}
