import { create } from "zustand";
import { roundTo } from "./format";

/**
 * View modes (master-plan §1): $, %, R, pips and privacy; R is the default.
 * One store for the whole shell, so the header switch drives every number on the page.
 */
export const VIEW_MODES = ["currency", "percent", "r", "pips", "privacy"] as const;
export type ViewMode = (typeof VIEW_MODES)[number];
export const DEFAULT_VIEW_MODE: ViewMode = "r";

interface ViewModeState {
  readonly mode: ViewMode;
  setMode: (mode: ViewMode) => void;
}

export const useViewMode = create<ViewModeState>((set) => ({
  mode: DEFAULT_VIEW_MODE,
  setMode: (mode) => set({ mode }),
}));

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

const signOf = (rounded: number, signed: boolean) => (!signed ? (rounded < 0 ? MINUS : "") : rounded > 0 ? "+" : rounded < 0 ? MINUS : "");

/** "+$1,950.00", "−$1,062.50"; unsigned for balances: "$110,554.45". */
export function formatUsd(value: number, { signed = true, digits = 2 }: { signed?: boolean; digits?: number } = {}): string {
  const rounded = roundTo(value, digits);
  const body = Math.abs(rounded).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${signOf(rounded, signed)}$${body}`;
}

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
  /** Short axis label: "2R", "$2k", "2%", "20", "" (privacy hides axis values). */
  readonly tick: (value: number) => string;
  /** Short name for headings and aria labels. */
  readonly name: string;
  readonly masked: boolean;
}

const plain = (value: number, digits: number, suffix: string, signed: boolean) => {
  const rounded = roundTo(value, digits);
  return `${signOf(rounded, signed)}${Math.abs(rounded).toFixed(digits)}${suffix}`;
};

const compactUsd = (value: number) => {
  const sign = value < 0 ? MINUS : "";
  const abs = Math.abs(value);
  return abs >= 1000 ? `${sign}$${roundTo(abs / 1000, 1)}k` : `${sign}$${roundTo(abs, 0)}`;
};

/** The formatter set for a view mode. `signed` is off for levels such as an account balance. */
export function unitFor(mode: ViewMode, { signed = true }: { signed?: boolean } = {}): Unit {
  switch (mode) {
    case "currency":
      return { mode, name: "$", masked: false, full: (v) => formatUsd(v, { signed }), tick: compactUsd };
    case "percent":
      return { mode, name: "%", masked: false, full: (v) => plain(v, 2, "%", signed), tick: (v) => plain(v, 0, "%", false) };
    case "pips":
      return { mode, name: "gross pips", masked: false, full: (v) => plain(v, 1, " pips", signed), tick: (v) => plain(v, 0, "", false) };
    case "privacy":
      return { mode, name: "hidden", masked: true, full: () => MASK, tick: () => "" };
    case "r":
      return { mode, name: "R", masked: false, full: (v) => plain(v, 2, "R", signed), tick: (v) => plain(v, 0, "R", false) };
  }
}

/** Sum of amounts, unit by unit, unrounded. */
export function sumAmounts(amounts: readonly Amount[]): Amount {
  return amounts.reduce((acc, a) => ({ r: acc.r + a.r, usd: acc.usd + a.usd, pips: acc.pips + a.pips }), { r: 0, usd: 0, pips: 0 });
}
