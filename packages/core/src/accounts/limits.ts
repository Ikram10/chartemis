/**
 * A firm's account limits (Phase 2; Ikram, 23 Nov 2026, Q71). These are account data the user
 * enters from their firm's terms, never trading rules: the user's own rules are in RULES.
 *
 * Every % limit is a % of the account's base balance, which a scaling plan can raise. An
 * equity-based floor needs live equity: without it the result is "needs-equity", never a guess.
 * Floors return a status for anything the database can hold, so a blown account never throws.
 */

import { pad2, wallTime, zonedWallTimeToUtc } from "../time/zones";

/** A limit as a % of the base balance, or a fixed amount in the account currency. */
export type FirmLimit = { readonly kind: "pct"; readonly pct: number } | { readonly kind: "amount"; readonly amount: number };

export type DailyLossBasis = "start_of_day_balance" | "start_of_day_equity" | "higher_of_balance_or_equity" | "trailing_equity";
export type MaxLossTrailingBase = "highest_balance" | "highest_equity";

export type FloorResult =
  | { readonly status: "ok"; readonly floor: number }
  | { readonly status: "needs-equity" }
  /** A fixed loss limit bigger than the base balance, for example after the base was lowered. */
  | { readonly status: "limit-above-base" };

export type FloorStatus = "hit" | "clear" | "unknown";

/** What the Add account form starts with when Daily loss is turned on. All editable; no firm is implied. */
export const DAILY_LOSS_FORM_DEFAULTS = {
  pct: 5,
  basis: "start_of_day_balance",
  resetTime: "00:00",
  resetZone: "Europe/Prague",
} as const satisfies { pct: number; basis: DailyLossBasis; resetTime: string; resetZone: string };

const assertPositive = (value: number, label: string) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${label} must be a positive number`);
};

const assertFinite = (value: number, label: string) => {
  if (!Number.isFinite(value)) throw new RangeError(`${label} must be a number`);
};

/** A balance or equity that may not be known yet. A real account can be at or below zero. */
const known = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value);

/** Equity can't go below zero for a limit to fire, so no floor is negative. */
const floorAt = (level: number): FloorResult => ({ status: "ok", floor: Math.max(0, level) });

const aboveBase = (limit: FirmLimit, baseBalance: number) => limit.kind === "amount" && limit.amount > baseBalance;

/** A limit in money. A % is always of the base balance, so a scaling plan moves it. */
export function limitAmount(limit: FirmLimit, baseBalance: number): number {
  assertPositive(baseBalance, "Base balance");
  if (limit.kind === "amount") {
    assertPositive(limit.amount, "Limit amount");
    return limit.amount;
  }
  if (!Number.isFinite(limit.pct) || limit.pct <= 0 || limit.pct > 100) throw new RangeError("Limit % must be above 0 and at most 100");
  return (baseBalance * limit.pct) / 100;
}

export interface DailyFloorInput {
  readonly basis: DailyLossBasis;
  readonly limit: FirmLimit;
  readonly baseBalance: number;
  readonly dayStartBalance: number;
  readonly dayStartEquity?: number | null;
  /** Highest equity since the last daily reset. */
  readonly highestEquityToday?: number | null;
}

/** The day's floor: equity at or below it has hit the firm's limit (`floorStatus`). */
export function dailyLossFloor({ basis, limit, baseBalance, dayStartBalance, dayStartEquity, highestEquityToday }: DailyFloorInput): FloorResult {
  const amount = limitAmount(limit, baseBalance);
  assertFinite(dayStartBalance, "Day-start balance");
  if (aboveBase(limit, baseBalance)) return { status: "limit-above-base" };
  switch (basis) {
    case "start_of_day_balance":
      return floorAt(dayStartBalance - amount);
    case "start_of_day_equity":
      return known(dayStartEquity) ? floorAt(dayStartEquity - amount) : { status: "needs-equity" };
    case "higher_of_balance_or_equity":
      return known(dayStartEquity) ? floorAt(Math.max(dayStartBalance, dayStartEquity) - amount) : { status: "needs-equity" };
    case "trailing_equity":
      return known(highestEquityToday) ? floorAt(highestEquityToday - amount) : { status: "needs-equity" };
  }
}

export type MaxLossInput = {
  readonly limit: FirmLimit;
  readonly baseBalance: number;
} & (
  | { readonly kind: "static" }
  | { readonly kind: "trailing"; readonly trailingBase: "highest_balance"; readonly highestBalance: number }
  | { readonly kind: "trailing"; readonly trailingBase: "highest_equity"; readonly highestEquity?: number | null }
);

/** The max-loss floor. A trailing floor starts from the base balance and only moves up from there. */
export function maxLossFloor(input: MaxLossInput): FloorResult {
  const amount = limitAmount(input.limit, input.baseBalance);
  if (aboveBase(input.limit, input.baseBalance)) return { status: "limit-above-base" };
  if (input.kind === "static") return floorAt(input.baseBalance - amount);
  if (input.trailingBase === "highest_balance") {
    assertFinite(input.highestBalance, "Highest balance");
    return floorAt(Math.max(input.baseBalance, input.highestBalance) - amount);
  }
  return known(input.highestEquity) ? floorAt(Math.max(input.baseBalance, input.highestEquity) - amount) : { status: "needs-equity" };
}

/**
 * Where equity stands against a floor, in whole cents. Exactly on the floor is hit (Q85, Ikram,
 * 23 Nov 2026). Unknown equity is "unknown", never "clear".
 */
export function floorStatus(equity: number | null | undefined, floor: number): FloorStatus {
  if (!known(equity) || !Number.isFinite(floor)) return "unknown";
  return Math.round(equity * 100) <= Math.round(floor * 100) ? "hit" : "clear";
}

/** The balance at which the profit target is reached. */
export const profitTargetBalance = (limit: FirmLimit, baseBalance: number): number => baseBalance + limitAmount(limit, baseBalance);

const ZONE_NAME = /^(UTC|(Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)\/[A-Za-z0-9_+-]+(\/[A-Za-z0-9_+-]+)*)$/;

/** A daily reset zone: UTC or a real Area/Location name. Same pattern as migration 0006. */
export function isValidTimeZone(zone: string): boolean {
  if (!ZONE_NAME.test(zone)) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export interface TradingDay {
  /** "YYYY-MM-DD": the date the current firm day started on, in the reset zone. */
  readonly key: string;
  /** The instant that firm day started. */
  readonly startsAt: Date;
}

/** "HH:MM", or "HH:MM:00" as Postgres returns it. */
const RESET_TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::00)?$/;

/**
 * The firm's trading day an instant falls in, for a daily reset at a wall-clock time in a zone.
 * Compares real instants, so a DST change cannot move a time back a day: a reset in a repeated
 * hour happens once, at its second occurrence; a reset in a skipped hour happens at the jump.
 */
export function tradingDay(instant: Date, resetTime: string, resetZone: string): TradingDay {
  const match = RESET_TIME.exec(resetTime);
  if (!match) throw new RangeError('Reset time must be "HH:MM" or "HH:MM:00"');
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const w = wallTime(instant, resetZone);

  const startOn = (dayOffset: number) => {
    const d = new Date(Date.UTC(w.year, w.month - 1, w.day + dayOffset));
    const [y, m, day] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
    return { key: `${y}-${pad2(m)}-${pad2(day)}`, startsAt: zonedWallTimeToUtc(y, m, day, hour, minute, resetZone) };
  };

  // Next day first: at a DST change the local date can already be past a reset late in the day.
  for (const offset of [1, 0, -1]) {
    const candidate = startOn(offset);
    if (candidate.startsAt.getTime() <= instant.getTime()) return candidate;
  }
  return startOn(-2);
}
