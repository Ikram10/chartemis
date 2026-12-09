/**
 * Open P&L typed by hand (audit P0-5, Ikram 9 Dec 2026): until open-position prices are tracked,
 * a firm limit measured from equity can't be placed. The trader types the floating P&L now, and
 * optionally what the trades can't show (equity at the firm's reset, highest equity), so the limit
 * gets a number. Pure: no rule or threshold is added; the floors stay core's (limits.ts).
 *
 * Kept in this browser until the firm's next daily reset (a cookie, no migration).
 *
 * What is assumed when a field isn't typed, and why:
 * - equity at the reset = the balance at the reset (no position was open then);
 * - highest equity today = the most the realised balance and equity now show. It can only be
 *   lower than the truth, so the trailing floor can sit lower and the room can be overstated:
 *   such a room is marked as an estimate ("up to") until the high is typed;
 * - highest equity overall = the highest closed balance or equity now, the same way.
 */

import { tradingDay } from "@chartemis/core";
import type { AccountForm } from "./model";

/** What the trader typed, in the account's currency. */
export interface OpenEntry {
  /** Floating P&L of the open positions now; negative for a loss. */
  readonly pnl: number;
  /** When it was typed (ISO instant). */
  readonly at: string;
  /** Equity at the firm's daily reset, when a position was open then. */
  readonly dayStartEquity: number | null;
  /** Highest equity since the firm's daily reset. */
  readonly highestEquityToday: number | null;
  /** Highest equity the account has reached. */
  readonly highestEquity: number | null;
}

export type OpenAsk = "dayStartEquity" | "highestEquityToday" | "highestEquity";

/** The extra fields an account's rules need beyond the open P&L, in form order. */
export function openAsks(rules: AccountForm["rules"]): OpenAsk[] {
  const asks: OpenAsk[] = [];
  const basis = rules.dailyLoss?.basis;
  if (basis === "start_of_day_equity" || basis === "higher_of_balance_or_equity") asks.push("dayStartEquity");
  if (basis === "trailing_equity") asks.push("highestEquityToday");
  if (rules.maxLoss?.kind === "trailing" && rules.maxLoss.trailingBase === "highest_equity") asks.push("highestEquity");
  return asks;
}

export interface EquityAnchors {
  readonly equity: number;
  readonly dayStartEquity: number;
  readonly highestEquityToday: number;
  readonly highestEquity: number;
  /** Which floor's room may be overstated: its high wasn't typed. */
  readonly estimate: { readonly daily: boolean; readonly max: boolean };
}

/** The equity figures core's floors take, from what was typed and what the trades show. */
export function equityAnchors(
  entry: OpenEntry,
  { balance, dayStartBalance, highestBalance }: { readonly balance: number; readonly dayStartBalance: number; readonly highestBalance: number },
  rules: AccountForm["rules"],
): EquityAnchors {
  const equity = balance + entry.pnl;
  const dayStartEquity = entry.dayStartEquity ?? dayStartBalance;
  // A high is never below what is already known, whatever was typed.
  const highestEquityToday = Math.max(entry.highestEquityToday ?? -Infinity, dayStartEquity, balance, equity);
  const highestEquity = Math.max(entry.highestEquity ?? -Infinity, highestBalance, equity, highestEquityToday);
  const trailsToday = rules.dailyLoss?.basis === "trailing_equity";
  const trailsHigh = rules.maxLoss?.kind === "trailing" && rules.maxLoss.trailingBase === "highest_equity";
  return {
    equity,
    dayStartEquity,
    highestEquityToday,
    highestEquity,
    estimate: { daily: trailsToday && entry.highestEquityToday === null, max: trailsHigh && entry.highestEquity === null },
  };
}

/** Largest amount accepted, so a typo can't make a cookie or a figure absurd. */
export const OPEN_MAX = 1e10;

export type OpenInput = { readonly pnl: string; readonly dayStartEquity?: string; readonly highestEquityToday?: string; readonly highestEquity?: string };
export type OpenParse = { readonly ok: true; readonly value: Omit<OpenEntry, "at"> } | { readonly ok: false; readonly field: keyof OpenInput; readonly message: string };

/** A typed amount: commas as thousands separators, a leading − or - for a loss. */
const amount = (raw: string | undefined): number | null | undefined => {
  const text = (raw ?? "").trim().replace(/[\s,]/g, "").replace(/^[−–]/, "-");
  if (!text) return null;
  if (!/^-?\d+(\.\d+)?$/.test(text)) return undefined;
  const n = Number(text);
  return Number.isFinite(n) && Math.abs(n) <= OPEN_MAX ? n : undefined;
};

/** The form's text, checked. Only the fields the account asks for are read. */
export function parseOpenInput(input: OpenInput, asks: readonly OpenAsk[]): OpenParse {
  const pnl = amount(input.pnl);
  if (pnl === null) return { ok: false, field: "pnl", message: "Enter your open P&L (0 with nothing open)." };
  if (pnl === undefined) return { ok: false, field: "pnl", message: "Enter an amount, like −250 or 1,200." };
  const value = { pnl, dayStartEquity: null as number | null, highestEquityToday: null as number | null, highestEquity: null as number | null };
  for (const ask of asks) {
    const n = amount(input[ask]);
    if (n === undefined || (n !== null && n <= 0)) return { ok: false, field: ask, message: "Enter a positive amount, or leave it empty." };
    value[ask] = n;
  }
  return { ok: true, value };
}

/** The cookie that holds one account's entry in this browser. */
export const openCookieName = (accountId: string) => `chartemis-open-${accountId}`;

/** What the cookie stores: whose it is and which firm day it is for, so it never applies to another user or day. */
export interface OpenCookie extends OpenEntry {
  readonly user: string;
  readonly day: string;
}

const num = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= OPEN_MAX ? v : undefined);

/** A cookie's value read back; null when it is missing, malformed, another user's or another day's. */
export function readOpenCookie(raw: string | undefined, user: string, day: string, now?: number): OpenEntry | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.user !== user || o.day !== day || typeof o.at !== "string" || Number.isNaN(Date.parse(o.at))) return null;
  // A time ahead of now would hide the entry's age (server review): refused.
  if (Date.parse(o.at) > (now ?? Date.now()) + 60_000) return null;
  const pnl = num(o.pnl);
  const dayStartEquity = num(o.dayStartEquity ?? null);
  const highestEquityToday = num(o.highestEquityToday ?? null);
  const highestEquity = num(o.highestEquity ?? null);
  if (pnl === null || pnl === undefined || dayStartEquity === undefined || highestEquityToday === undefined || highestEquity === undefined) return null;
  return { pnl, at: o.at, dayStartEquity, highestEquityToday, highestEquity };
}

/** Minutes after which a typed open P&L is called old: prices move. */
export const OPEN_STALE_MINUTES = 30;

/**
 * The firm day an entry belongs to: the daily loss limit's own reset when the account has one,
 * else midnight in your zone. An entry from an earlier day is never read again.
 */
export function openDay(rules: AccountForm["rules"], now: Date, zone: string): { readonly key: string; readonly endsAt: Date } {
  const reset = rules.dailyLoss ? { time: rules.dailyLoss.resetTime, zone: rules.dailyLoss.resetZone } : { time: "00:00", zone };
  const day = tradingDay(now, reset.time, reset.zone);
  // The next reset: the firm day 26 hours after this one started (a DST day is 23 or 25 hours long).
  const next = tradingDay(new Date(day.startsAt.getTime() + 26 * 3_600_000), reset.time, reset.zone);
  return { key: day.key, endsAt: next.startsAt };
}
