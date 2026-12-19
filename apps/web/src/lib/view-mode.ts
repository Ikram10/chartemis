import { create } from "zustand";
import type { StepName } from "@chartemis/core";
import { usePageCurrency } from "@/components/currency-context";
import { usePageSteps } from "@/components/steps-context";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { roundTo } from "./format";
import { REVIEW_PRIVACY } from "./review/links";

/**
 * View modes (master-plan §1): $, %, R, pips and privacy; R is the default.
 * One store for the whole shell, so the header switch drives every number on the page.
 */
export const VIEW_MODES = ["currency", "percent", "r", "pips", "privacy"] as const;
export type ViewMode = (typeof VIEW_MODES)[number];
export const DEFAULT_VIEW_MODE: ViewMode = "r";

interface ViewModeState {
  readonly mode: ViewMode;
  /** The last unit chosen ($, %, R or pips), so turning privacy off returns to it (Ikram, 8 Dec 2026). */
  readonly lastUnit: Exclude<ViewMode, "privacy">;
  setMode: (mode: ViewMode) => void;
  /** Privacy on, or back to the last unit. */
  togglePrivacy: () => void;
}

export const useViewMode = create<ViewModeState>((set) => ({
  mode: DEFAULT_VIEW_MODE,
  lastUnit: "r",
  setMode: (mode) => set(mode === "privacy" ? { mode } : { mode, lastUnit: mode }),
  togglePrivacy: () => set((s) => ({ mode: s.mode === "privacy" ? s.lastUnit : "privacy" })),
}));

// Mirror just the privacy bit for the review loader, so a private navigation never streams note text.
if (typeof document !== "undefined") {
  if (document.cookie.split("; ").includes(`${REVIEW_PRIVACY}=1`)) useViewMode.setState({ mode: "privacy" });
  useViewMode.subscribe(({ mode }, previous) => {
    if ((mode === "privacy") !== (previous.mode === "privacy")) {
      document.cookie = `${REVIEW_PRIVACY}=${mode === "privacy" ? "1" : "0"}; Path=/; SameSite=Lax`;
    }
  });
}

/** One amount in every unit a view mode can show. R and $ are net of costs; pips are the gross price move. */
export interface Amount {
  readonly r: number;
  readonly usd: number;
  readonly pips: number;
}

export interface UnitContext {
  /** Account starting balance, the base for %. */
  readonly startingBalance: number;
}

const MINUS = "−";
export const MASK = "•••";

/**
 * Money in privacy mode: $ amounts, % of balance, commission, swap and balances are hidden
 * (Ikram, 19 Nov 2026). The numbers are replaced before they reach the page.
 */
export const MONEY_HIDDEN: Unit = {
  mode: "privacy",
  name: "hidden",
  netName: "net result",
  masked: true,
  full: () => MASK,
  tick: () => "",
};

const signOf = (rounded: number, signed: boolean) => (!signed ? (rounded < 0 ? MINUS : "") : rounded > 0 ? "+" : rounded < 0 ? MINUS : "");

/** "+£1,950.00", "−€1,062.50"; unsigned for balances: "$110,554.45". */
export function formatMoney(value: number, symbol: string, { signed = true, digits = 2 }: { signed?: boolean; digits?: number } = {}): string {
  const rounded = roundTo(value, digits);
  const body = Math.abs(rounded).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${signOf(rounded, signed)}${symbol}${body}`;
}

/** "+$1,950.00", "−$1,062.50"; unsigned for balances: "$110,554.45". */
export const formatUsd = (value: number, options?: { signed?: boolean; digits?: number }): string => formatMoney(value, "$", options);

/** A value in the unit of `mode`. Privacy keeps the R value so charts keep their shape; labels are masked. */
export function valueIn(amount: Amount, mode: ViewMode, { startingBalance }: UnitContext): number {
  switch (mode) {
    case "currency":
      return amount.usd;
    case "percent":
      return (amount.usd / startingBalance) * 100;
    case "pips":
      return amount.pips;
    case "r":
    case "privacy":
      return amount.r;
  }
}

export interface Unit {
  readonly mode: ViewMode;
  /** Full label: "+1.95R", "+$1,950.00", "+1.95%", "+20.0 pips", "•••". */
  readonly full: (value: number) => string;
  /**
   * Short axis label: "2R", "$2k", "2%", "20", "" (privacy hides axis values). `step` is the
   * gap between ticks; it sets the decimals so a 0.5 step never prints as duplicated integers.
   */
  readonly tick: (value: number, step?: number) => string;
  /** Short name for headings and aria labels. */
  readonly name: string;
  /** The result's name in headings: "net R", "net $", "net %", "gross pips" (pips are never net), "net result". */
  readonly netName: string;
  readonly masked: boolean;
}

const plain = (value: number, digits: number, suffix: string, signed: boolean) => {
  const rounded = roundTo(value, digits);
  return `${signOf(rounded, signed)}${Math.abs(rounded).toFixed(digits)}${suffix}`;
};

/** Decimals that keep each tick distinct at a 1-2-5 step: 1 → 0, 0.5 → 1, 0.05 → 2. */
const tickDecimals = (step = 1) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));

const compactMoney = (value: number, symbol: string) => {
  const sign = value < 0 ? MINUS : "";
  const abs = Math.abs(value);
  return abs >= 1000 ? `${sign}${symbol}${roundTo(abs / 1000, 1)}k` : `${sign}${symbol}${roundTo(abs, 0)}`;
};

/** The pips mode's formatters in an instrument's own step words ("gross ticks", "+20.0 ticks"; V1.2 P0-2). */
export function stepsUnit(steps: string, { signed = true }: { signed?: boolean } = {}): Unit {
  const pips = unitFor("pips");
  return { ...pips, name: `gross ${steps}`, netName: `gross ${steps}`, full: (v) => plain(v, 1, ` ${steps}`, signed) };
}

/** `unitFor`, with the pips mode in the page's own step words (V1.2 P2-a): "gross ticks". */
export function unitIn(mode: ViewMode, step: StepName | null, opts: { signed?: boolean; currency?: Currency | "mixed" | null } = {}): Unit {
  return mode === "pips" && step && step !== "pip" ? stepsUnit(`${step}s`, opts) : unitFor(mode, opts);
}

/** "Gross pips", "Gross ticks": the pips mode's figure label. */
export const grossStepsLabel = (step: StepName | null) => `Gross ${step ?? "pip"}s`;

/** The formatter set for a view mode. `signed` is off for levels such as an account balance. */
export function unitFor(mode: ViewMode, { signed = true, currency }: { signed?: boolean; currency?: Currency | "mixed" | null } = {}): Unit {
  switch (mode) {
    case "currency": {
      const symbol = currency && currency !== "mixed" ? CURRENCY_SYMBOL[currency] : "$";
      return { mode, name: symbol, netName: `net ${symbol}`, masked: false, full: (v) => formatMoney(v, symbol, { signed }), tick: (v) => compactMoney(v, symbol) };
    }
    case "percent":
      return {
        mode,
        name: "%",
        netName: "net %",
        masked: false,
        full: (v) => plain(v, 2, "%", signed),
        tick: (v, step) => plain(v, tickDecimals(step), "%", false),
      };
    case "pips":
      return {
        mode,
        name: "gross pips",
        netName: "gross pips",
        masked: false,
        full: (v) => plain(v, 1, " pips", signed),
        tick: (v, step) => plain(v, tickDecimals(step), "", false),
      };
    case "privacy":
      // Privacy hides money and size, not results (Ikram, 19 Nov 2026): amounts read in R.
      return {
        mode,
        name: "R",
        netName: "net R",
        masked: false,
        full: (v) => plain(v, 2, "R", signed),
        tick: (v, step) => plain(v, tickDecimals(step), "R", false),
      };
    case "r":
      return {
        mode,
        name: "R",
        netName: "net R",
        masked: false,
        full: (v) => plain(v, 2, "R", signed),
        tick: (v, step) => plain(v, tickDecimals(step), "R", false),
      };
  }
}

/** Sum of amounts, unit by unit, unrounded. */
export function sumAmounts(amounts: readonly Amount[]): Amount {
  return amounts.reduce((acc, a) => ({ r: acc.r + a.r, usd: acc.usd + a.usd, pips: acc.pips + a.pips }), { r: 0, usd: 0, pips: 0 });
}

/**
 * Lots in privacy mode (Ikram, 19 Nov 2026): position size is private, so the number never
 * reaches the page; pips and R stay visible. Commission, swap and balance are masked the same
 * way through their money formatters.
 */
export function useLots(format?: (lots: number) => string) {
  const mode = useViewMode((s) => s.mode);
  // `format`: the instrument's own size format (V1.2 P0-2), e.g. whole contracts; else two decimals.
  return (lots: number) => (mode === "privacy" ? MASK : format ? format(lots) : roundTo(lots, 2).toFixed(2));
}

/**
 * The mode figures follow: with accounts in different currencies the money view shows R, as the
 * switch does (Q93); with trades in different price steps the pips view does too (V1.2 P2-a).
 */
export function shownMode(mode: ViewMode, mixed: boolean, pipsOff = false, percentOff = false): ViewMode {
  if ((mixed && mode === "currency") || (percentOff && mode === "percent") || (pipsOff && mode === "pips")) return "r";
  return mode;
}

/** The stored view mode, as the page shows it (`shownMode`), with the page's steps. */
export function useShownMode(mixed: boolean): ViewMode {
  const steps = usePageSteps();
  const noBalance = usePageCurrency() === "mixed" || mixed;
  return shownMode(useViewMode((s) => s.mode), noBalance, steps.step === null, noBalance);
}
