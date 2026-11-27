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

export interface Instrument {
  readonly id: string;
  readonly symbol: string;
  readonly label: string;
  readonly assetClass: "forex" | "index" | "commodity" | "crypto" | "other";
  /** The price size of one pip, for example 0.0001. */
  readonly pipSize: number;
  readonly pipValue: PipValueRule;
  readonly src?: string;
}
