/**
 * A user's trading settings (3R-ii-a, Q-C): their risk rules, sessions, execution windows, news
 * rules and time zone. Every rule function in core takes these, with no defaults; Ikram's values
 * are one template among others (`templates/trading.ts`). `null` means the rule is off.
 */

/** Minutes from midnight on the settings' clock (0–1440). */
export type ClockMinutes = number;

export interface DrawdownRule {
  /** The drawdown from the equity peak that cuts risk, % (negative; reaching it counts). */
  readonly triggerPct: number;
  /** The risk per trade while it is cut, %. */
  readonly reducedRiskPct: number;
  /** Risk is restored once this fraction of the deepest drawdown is recovered (0–1; reaching it counts). */
  readonly restoreFraction: number;
}

export interface RiskSettings {
  /** Max risk per trade, % of balance. */
  readonly maxRiskPct: number | null;
  /** Max risk on a discretionary trade, %. */
  readonly discretionRiskPct: number | null;
  /** Stop trading for the day at this realised loss, % (negative). */
  readonly dailyStopPct: number | null;
  readonly maxTradesPerDay: number | null;
  /** Max open risk across all positions, %. */
  readonly maxOpenRiskPct: number | null;
  readonly drawdown: DrawdownRule | null;
  /** "limit": limit orders only; "any": no rule. */
  readonly orderType: "limit" | "any";
  readonly stopNeverWidened: boolean;
}

/**
 * The clock sessions are written on. With an anchor zone, times are the display zone's times in
 * its normal relation to the anchor (for Ikram: UK times anchored to New York), so in weeks when
 * only one of the two zones has changed its clocks they run an hour early or late with the anchor.
 * With no anchor, they are plain display-zone times.
 */
export interface ClockSettings {
  readonly timeZone: string;
  readonly anchorZone: string | null;
}

export interface SessionSetting {
  readonly id: string;
  readonly label: string;
  /** Start and end on the settings' clock; end is exclusive. */
  readonly start: ClockMinutes;
  readonly end: ClockMinutes;
  readonly entriesAllowed: boolean;
  /** Where a template's value comes from (templates only). */
  readonly src?: string;
}

export interface ExecutionWindowSetting {
  readonly id: string;
  /** Also its tag value, for example "7 - 8am". */
  readonly label: string;
  readonly sessionId: string;
  readonly start: ClockMinutes;
  readonly end: ClockMinutes;
}

export type NewsMode = "session" | "window" | "warn";

export interface NewsReleaseSetting {
  /** A key of the news catalogue (`settings/news-catalogue.ts`). */
  readonly key: string;
  readonly mode: NewsMode;
  /** Minutes either side of the release, for "window". */
  readonly minutes: number | null;
}

export interface NewsSettings {
  /** In order: the first release that matches decides, blocks before windows before warnings. */
  readonly releases: readonly NewsReleaseSetting[];
  /** Cancel unfilled limit orders this many minutes before a blocking release; null = no rule. */
  readonly cancelPendingMinutesBefore: number | null;
  /**
   * A session block for a release at or after the start of `fromSessionId` blocks
   * `blocksSessionId` (for Ikram: from the London Lull on, New York). Otherwise a release blocks
   * the entries-allowed session it falls in, or nothing.
   */
  readonly lateRelease: { readonly fromSessionId: string; readonly blocksSessionId: string } | null;
}

export interface TradingSettings extends ClockSettings {
  readonly risk: RiskSettings;
  readonly sessions: readonly SessionSetting[];
  readonly executionWindows: readonly ExecutionWindowSetting[];
  readonly news: NewsSettings;
}

/**
 * A pip value names its currency (Ikram, 26 Nov 2026, Q115). Absent means "USD", the template's
 * currency, until migration 0018 stores it. There is no conversion: a trade on an account in another
 * currency has no R (see `pipValueFor`).
 */
export type PipValueRule =
  /** A fixed amount per pip per standard lot. */
  | { readonly kind: "fixed"; readonly amount: number; readonly currency?: string }
  /** This amount divided by the pair's rate (for a USD account on a USD-based pair). */
  | { readonly kind: "quoteDivided"; readonly amount: number; readonly currency?: string };

/** The currency a pip value is in (Q115). */
export const PIP_VALUE_DEFAULT_CURRENCY = "USD";

export const ASSET_CLASSES = ["forex", "index", "commodity", "crypto", "stock", "future", "other"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

/**
 * The contract spec (V1.2 P0-2, Ikram 6 Dec 2026): the pip model is kept and named. A tick or a point
 * is a pip with another name, and a share, contract or coin is a lot with its own size step. ES is a
 * future priced in ticks of 0.25 at $12.50 per contract, traded in whole contracts.
 */
export const SIZE_UNITS = ["lot", "share", "contract", "coin", "unit"] as const;
export type SizeUnit = (typeof SIZE_UNITS)[number];
export const STEP_NAMES = ["pip", "tick", "point"] as const;
export type StepName = (typeof STEP_NAMES)[number];

/**
 * An instrument's own costs (V1.2 P0-3), in the pip value's currency. All optional; absent or null = none.
 * Booked by core `tradeCosts`: commission per unit is round turn, the % of notional is charged on the
 * entry and the exit, and the fee is once per trade.
 */
export interface InstrumentCosts {
  /** Round-turn commission per lot, share, contract or coin (up to 4 decimals). */
  readonly commissionPerUnit?: number | null;
  /** A flat fee per trade. */
  readonly feePerTrade?: number | null;
  /** % of the notional, charged on the entry and on the exit (up to 4 decimals). */
  readonly notionalPct?: number | null;
}

export interface Instrument {
  readonly id: string;
  readonly symbol: string;
  readonly label: string;
  readonly assetClass: AssetClass;
  /** The price size of one pip (or tick, or point), for example 0.0001. */
  readonly pipSize: number;
  /** The value of one pip per unit (lot, share, contract, coin). */
  readonly pipValue: PipValueRule;
  /** What one unit of size is called. Absent = "lot". */
  readonly unit?: SizeUnit;
  /** What one price step is called. Absent = "pip". */
  readonly stepName?: StepName;
  /** The size step, for example 0.01 lot or 1 contract. Absent = 0.01. */
  readonly sizeStep?: number;
  /** The smallest size. Absent = the size step. */
  readonly minSize?: number;
  readonly costs?: InstrumentCosts;
  readonly src?: string;
}

/** An instrument's spec with every default filled in. */
export interface InstrumentSpec {
  readonly unit: SizeUnit;
  readonly stepName: StepName;
  readonly sizeStep: number;
  readonly minSize: number;
  readonly costs: { readonly commissionPerUnit: number | null; readonly feePerTrade: number | null; readonly notionalPct: number | null };
}

export const DEFAULT_SIZE_STEP = 0.01;

export function instrumentSpec(i: Pick<Instrument, "unit" | "stepName" | "sizeStep" | "minSize" | "costs">): InstrumentSpec {
  const sizeStep = i.sizeStep ?? DEFAULT_SIZE_STEP;
  return {
    unit: i.unit ?? "lot",
    stepName: i.stepName ?? "pip",
    sizeStep,
    minSize: i.minSize ?? sizeStep,
    costs: { commissionPerUnit: i.costs?.commissionPerUnit ?? null, feePerTrade: i.costs?.feePerTrade ?? null, notionalPct: i.costs?.notionalPct ?? null },
  };
}
