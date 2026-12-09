/**
 * An account's realised balance from its trades and prop transactions (Phase 4B-iii-a; Ikram, 26 Nov
 * 2026, Q81 and Q86):
 * - balance = start + net of closed trades − payouts;
 * - a reset starts the account again at its start balance: trades before it no longer count toward
 *   the balance, the peak, the day start or the trading days (they stay in the journal);
 * - a trading day is the firm day a closed trade opened on (Q126, as FTMO counts);
 * - fees never change the balance;
 * - a payout lowers the equity peak by the same amount, so a withdrawal never reads as a drawdown.
 *
 * The start is the account's base balance (Q94, Q96: it equals the initial balance unless a scaling
 * plan raised it). A transaction is a date with no time: it counts at the start of that day in the
 * user's zone, before that day's trades. Missed and sample trades are left out here, once.
 */

import { dateKeyIn, zonedWallTimeToUtc } from "../time/zones";
import { tradingDay } from "./limits";

export interface LedgerTrade {
  readonly tradeType: "live" | "missed" | "sample";
  /** Null for a missed trade. */
  readonly closedAt: Date | null;
  /**
   * When it opened: a trading day is the firm day a trade OPENED (Q126, Ikram 9 Dec 2026, as FTMO
   * counts). A trade counts once closed; without an open time its close day is used.
   */
  readonly openedAt?: Date | null;
  /** Net P&L in the account's currency; null for a missed trade. */
  readonly net: number | null;
}

export interface LedgerTransaction {
  readonly kind: "fee" | "reset" | "payout";
  readonly amount: number;
  /** "YYYY-MM-DD", the day it happened. */
  readonly date: string;
}

export interface LedgerInput {
  readonly start: number;
  readonly trades: readonly LedgerTrade[];
  readonly transactions: readonly LedgerTransaction[];
  readonly now: Date;
  /** The user's time zone: transaction dates are read in it, and so is the day without a firm reset. */
  readonly timeZone: string;
  /** The firm's daily reset (the account's daily-loss reset time and zone); null = midnight in the user's zone. */
  readonly dayReset: { readonly time: string; readonly zone: string } | null;
}

export interface Ledger {
  /** The realised balance now. */
  readonly balance: number;
  /** The highest balance since the last reset (the start counts), lowered by each payout since. */
  readonly peak: number;
  /** The balance at the start of the firm's current day. */
  readonly dayStartBalance: number;
  /**
   * The balance at midnight today in the user's zone, and the lowest realised balance since then (your
   * own daily stop, risk_management §3, read on your day as Progress reads it; V1.1 P0-7). A payout or
   * reset today moves both with it, so it is never a day loss.
   */
  readonly ownDay: { readonly startBalance: number; readonly lowBalance: number };
  /** Distinct firm days a trade closed since the last reset was opened on (Q126). */
  readonly tradingDays: number;
  /** When the last reset counted from (the start of its day), or null. */
  readonly sinceReset: Date | null;
  /** Closed live trades counted (since the last reset). */
  readonly trades: number;
}

type Event = { readonly at: number; readonly order: number } & (
  | { readonly kind: "trade"; readonly net: number; readonly day: string; readonly openAt: number; readonly closeDay: string }
  | { readonly kind: "payout"; readonly amount: number }
  | { readonly kind: "reset" }
);

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The ledger's events in order (trades at their close, transactions at the start of their date). */
function ledgerEvents(input: LedgerInput): Event[] {
  if (!(Number.isFinite(input.start) && input.start > 0)) throw new RangeError("The start balance must be above 0");
  const dayOf = (at: Date) => (input.dayReset ? tradingDay(at, input.dayReset.time, input.dayReset.zone).key : dateKeyIn(at, input.timeZone));
  const events: Event[] = [];
  for (const t of input.trades) {
    if (t.tradeType !== "live" || t.closedAt === null || t.net === null) continue;
    if (!Number.isFinite(t.net)) throw new RangeError("A trade's net must be a finite number");
    if (t.closedAt.getTime() > input.now.getTime()) continue;
    const opened = t.openedAt ?? t.closedAt;
    events.push({ kind: "trade", at: t.closedAt.getTime(), order: 1, net: t.net, day: dayOf(opened), openAt: opened.getTime(), closeDay: dayOf(t.closedAt) });
  }
  for (const x of input.transactions) {
    const m = DATE.exec(x.date);
    if (!m) throw new RangeError(`A transaction date must be YYYY-MM-DD, got "${x.date}"`);
    // The start of that day in the user's zone, before any trade that day.
    const at = zonedWallTimeToUtc(Number(m[1]), Number(m[2]), Number(m[3]), 0, 0, input.timeZone).getTime();
    if (at > input.now.getTime()) continue;
    if (x.kind === "payout") {
      if (!(Number.isFinite(x.amount) && x.amount > 0)) throw new RangeError("A payout must be above 0");
      events.push({ kind: "payout", at, order: 0, amount: x.amount });
      // On the same date a payout counts before a reset: it is taken from the account the reset ends.
    } else if (x.kind === "reset") events.push({ kind: "reset", at, order: 0.5 });
    // Fees never change the balance (Q81).
  }
  events.sort((a, b) => a.at - b.at || a.order - b.order);
  return events;
}

/** The balance after one ledger event, for looking a balance up at any instant (5B-ii). */
export interface LedgerStep {
  /** Epoch ms of the event (a transaction: the start of its date in the user's zone). */
  readonly at: number;
  readonly kind: "trade" | "payout" | "reset";
  /** The realised balance just after it. */
  readonly balance: number;
}

/** Every event's balance, in order, computed once (same rules as `accountLedger`; up to `now`). */
export function ledgerSteps(input: LedgerInput): LedgerStep[] {
  let balance = input.start;
  return ledgerEvents(input).map((e) => {
    if (e.kind === "reset") balance = input.start;
    else if (e.kind === "payout") balance -= e.amount;
    else balance += e.net;
    return { at: e.at, kind: e.kind, balance };
  });
}

/** The balance just after every event at or before `at` (the start balance before any). */
export function balanceAtStep(steps: readonly LedgerStep[], start: number, at: number): number {
  let lo = 0;
  let hi = steps.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (steps[mid]!.at <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo ? steps[lo - 1]!.balance : start;
}

export function accountLedger(input: LedgerInput): Ledger {
  const dayStartOf = (at: Date): number => {
    if (input.dayReset) return tradingDay(at, input.dayReset.time, input.dayReset.zone).startsAt.getTime();
    const [y, m, d] = dateKeyIn(at, input.timeZone).split("-").map(Number) as [number, number, number];
    return zonedWallTimeToUtc(y, m, d, 0, 0, input.timeZone).getTime();
  };
  const events = ledgerEvents(input);

  const todayStart = dayStartOf(input.now);
  const [oy, om, od] = dateKeyIn(input.now, input.timeZone).split("-").map(Number) as [number, number, number];
  const ownTodayStart = zonedWallTimeToUtc(oy, om, od, 0, 0, input.timeZone).getTime();
  let ownStart: number | null = null;
  let ownLow: number | null = null;
  let balance = input.start;
  let peak = input.start;
  let dayStart: number | null = null;
  let sinceReset: Date | null = null;
  let days = new Set<string>();
  let trades = 0;
  for (const e of events) {
    // The balance at the firm's day start is the balance before the first event at or after it.
    // A payout or reset today is not a day loss: it moves the day start with it (Q81, Q86).
    const today = e.at >= todayStart;
    if (dayStart === null && today) dayStart = balance;
    const ownToday = e.at >= ownTodayStart;
    if (ownStart === null && ownToday) ownStart = ownLow = balance;
    if (e.kind === "reset") {
      if (today) dayStart = input.start;
      if (ownToday) ownStart = ownLow = input.start;
      balance = input.start;
      peak = input.start;
      days = new Set();
      trades = 0;
      sinceReset = new Date(e.at);
    } else if (e.kind === "payout") {
      if (today && dayStart !== null) dayStart -= e.amount;
      if (ownToday && ownStart !== null && ownLow !== null) {
        ownStart -= e.amount;
        ownLow -= e.amount;
      }
      balance -= e.amount;
      peak -= e.amount;
    } else {
      balance += e.net;
      peak = Math.max(peak, balance);
      if (ownToday && ownLow !== null) ownLow = Math.min(ownLow, balance);
      // Q126: the day it opened. A trade opened before the last reset and closed after it belongs to the new
      // attempt, but its open day was the old one's, so it counts on its close day (rules-auditor).
      days.add(sinceReset !== null && e.openAt < sinceReset.getTime() ? e.closeDay : e.day);
      trades++;
    }
  }
  return {
    balance,
    peak,
    dayStartBalance: dayStart ?? balance,
    ownDay: { startBalance: ownStart ?? balance, lowBalance: ownLow ?? balance },
    tradingDays: days.size, sinceReset, trades };
}
