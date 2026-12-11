"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { resultOf } from "@/components/result-badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { StepName } from "@chartemis/core";
import { usePageCurrency } from "@/components/currency-context";
import { usePageSteps } from "@/components/steps-context";
import type { Currency } from "@/lib/accounts/model";
import { unitIn, useViewMode, type ViewMode } from "@/lib/view-mode";
import { roundTo, shownSign } from "@/lib/format";
import { useReportsBase, useROnly } from "./reports-context";

const TONES = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
const TONE = (r: number | null) => (r === null ? "text-foreground" : TONES[resultOf(r)]);

/** An amount in every unit: R (null when no trade in it has one), money in the account currency, pips. */
export interface ShownAmount {
  readonly r: number | null;
  readonly usd: number;
  readonly pips: number;
}

/** An amount in the unit of the view mode; null when the unit has no figure (R for an amount with no R). */
export function shownValue(a: ShownAmount, mode: ViewMode, startBalance: number | null): number | null {
  switch (mode) {
    case "r":
    case "privacy":
      return a.r;
    case "currency":
      return a.usd;
    case "percent":
      return startBalance !== null && startBalance > 0 ? (a.usd / startBalance) * 100 : null;
    case "pips":
      return a.pips;
  }
}

/** The mode amounts read in: money and % need one currency (Q93), so with no base they read in R. */
export function useShownAmountMode(rOnly = false, startBalance?: number | null): { mode: ViewMode; base: number | null; step: StepName | null; currency: Currency | "mixed" | null } {
  const raw = useViewMode((s) => s.mode);
  // Pips, ticks and points are never added together (V1.2 P2-a): with a mix the pips view reads in R.
  const { step } = usePageSteps();
  const currency = usePageCurrency();
  const stored = raw === "pips" && step === null ? "r" : raw;
  const ctx = useReportsBase();
  const onlyR = useROnly();
  const base = startBalance !== undefined ? startBalance : ctx.startBalance;
  // A backtest page (ROnly): R, or privacy (which shows R too); never money, % or pips.
  if (onlyR) return { mode: stored === "privacy" ? "privacy" : "r", base: null, step, currency };
  // Under a Reports provider a null base or mixed currencies means no money at all (Q93). Elsewhere
  // (the Models pages) money shows as it is, and only % needs a base.
  const noMoney = rOnly || currency === "mixed" || (base === null && (startBalance !== undefined || ctx.present));
  const noPercent = noMoney || base === null;
  return { mode: (noMoney && stored === "currency") || (noPercent && stored === "percent") ? "r" : stored, base, step, currency };
}
const SIGN_TONES = { "1": "text-laurel", "-1": "text-terracotta", "0": "text-muted-foreground" } as const;

/**
 * An amount in the view mode, coloured by net R (sign always shown). `muted` greys it for a low
 * sample (design-direction §4): no win/loss colour, the sign stays.
 */
export function AmountText({
  amount,
  className,
  signed = true,
  muted = false,
  rOnly = false,
  startBalance,
}: {
  amount: ShownAmount;
  className?: string;
  signed?: boolean;
  muted?: boolean;
  /** Money and % aren't known here: show R in their place (pips and privacy stay). */
  rOnly?: boolean;
  /** The base for %; by default the Reports provider's (none = money and % read in R). */
  startBalance?: number | null;
}) {
  const { mode, base, step, currency } = useShownAmountMode(rOnly, startBalance);
  const unit = unitIn(mode, step, { signed, currency });
  const v = shownValue(amount, mode, base);
  // No trade in it has an R: never shown as 0R (non-negotiable 2).
  if (v === null) return <span className={cn("type-label font-normal text-muted-foreground", className)}>— no trades with R</span>;
  return <span className={cn("tabular-nums", unit.masked ? undefined : muted ? "text-muted-foreground" : TONE(amount.r), className)}>{unit.full(v ?? 0)}</span>;
}

/** A signed R figure (expectancy, realized R): sign and colour, visible in privacy too; greyed when muted. */
export function SignedRText({ value, className, muted = false, bySign = false }: { value: number | null; className?: string; muted?: boolean; /** An average (expectancy): coloured by its sign as shown, since ±0.1R applies to trades and days only (Q76). */ bySign?: boolean }) {
  // No trade in the set has an R (No stop): never shown as 0R (Q74).
  if (value === null) return <span className={cn("type-label font-normal text-muted-foreground", className)}>— no trades with R</span>;
  const tone = bySign ? SIGN_TONES[shownSign(value)] : TONE(value);
  return <span className={cn("tabular-nums", muted ? "text-muted-foreground" : tone, className)}>{signedR(value)}</span>;
}

/** "Net result" in R, $ and %; "Gross pips" (or ticks, points) in pips mode, where every figure is before costs. */
export function useNetLabel() {
  const { mode, step } = useShownAmountMode();
  return (net: string, gross = "Gross pips") => (mode === "pips" ? gross.replace("pips", `${step ?? "pip"}s`) : net);
}

/** A ratio, rate or R figure: the same in every mode, privacy included (it shows no money). */
export function PlainText({ children, className }: { children: string; className?: string }) {
  return <span className={cn("tabular-nums", className)}>{children}</span>;
}

export const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v)}%`);
/** A signed percentage with the typographic minus, one decimal. */
export const signedPct = (v: number | null) => {
  if (v === null) return "—";
  const shown = roundTo(v, 1);
  return `${shown > 0 ? "+" : shown < 0 ? "−" : ""}${Math.abs(shown).toFixed(1)}%`;
};
export const ratio = (v: number | null) => (v === null ? "—" : roundTo(v, 2).toFixed(2));
export const signedR = (v: number) => {
  const shown = roundTo(v, 2);
  return `${shown > 0 ? "+" : shown < 0 ? "−" : ""}${Math.abs(shown).toFixed(2)}R`;
};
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
