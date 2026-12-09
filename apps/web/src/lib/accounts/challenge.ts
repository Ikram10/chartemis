/**
 * The challenge widget's figures for one account (Phase 2C). Everything comes from the account's
 * own firm rules through core's limit maths (packages/core/src/accounts/limits.ts). Nothing here
 * adds a rule or a threshold.
 *
 * Q94 and Q96: before any trade, today's balance is the base balance, because a scaling plan changes
 * what the account holds. Equity-based floors need live equity, which Chartemis doesn't have yet,
 * so they say so instead of guessing.
 */

import { buffers, dailyLossFloor, floorStatus, limitAmount, maxLossFloor, profitTargetBalance, tradingDay, type BufferResult, type Buffers, type FirmLimit, type FloorResult } from "@chartemis/core";
import type { AccountForm, FirmLimitForm } from "./model";
import { equityAnchors, openAsks as asksFor, type OpenAsk, type OpenEntry } from "./open-equity";

export type FloorState = "clear" | "hit" | "needs-equity" | "limit-above-base";

export interface FloorRow {
  readonly state: FloorState;
  /** The level equity must stay above. Null when it can't be worked out. */
  readonly floor: number | null;
  /** Equity minus the floor. Null when the floor is unknown. */
  readonly room: number | null;
  /** What is left above the floor in R (3R-ii-b, D3). Null without a floor or with Risk per trade off. */
  readonly roomR: number | null;
  /** The room may be overstated: the floor trails a high that was assumed, not typed (P0-5). */
  readonly estimate: boolean;
}

export interface ChallengeView {
  /** The balance the floors and target are measured against. */
  readonly balance: number;
  /** Closed balance at the start of the firm's day. */
  readonly dayStartBalance: number;
  /** Your own day (midnight in your zone): its start balance and lowest realised balance, for your daily stop (P0-7). */
  readonly ownDay: { readonly startBalance: number; readonly lowBalance: number };
  readonly target: { readonly start: number; readonly balance: number; readonly progress: number; readonly reached: boolean } | null;
  readonly daily: (FloorRow & { readonly resetTime: string; readonly resetZone: string; readonly firmDay: string }) | null;
  readonly maxLoss: (FloorRow & { readonly kind: "static" | "trailing" }) | null;
  readonly tradingDays: { readonly done: number; readonly minimum: number; readonly met: boolean } | null;
  /** True when the account has no firm limit at all, so there is no widget to show. */
  readonly empty: boolean;
  /** What can still be lost today, and which limit binds (A9). Null when it can't be said. */
  readonly today: Buffers["today"];
  /** 1R in money (your Risk per trade × the balance), or null when Risk per trade is off. */
  readonly oneR: number | null;
  /** Your Risk per trade %, as passed in: null = off; undefined = not known here. */
  readonly riskPct: number | null | undefined;
  /** Open P&L typed by hand (P0-5): what it was, when, and the equity it gives. Null when none applies. */
  readonly open: { readonly entry: OpenEntry; readonly equity: number } | null;
  /**
   * The fields typed beside the open P&L when a firm limit is measured from equity (P0-5); empty when
   * no limit needs equity, so no open P&L is asked for.
   */
  readonly openAsks: readonly OpenAsk[];
}

export interface ChallengeInput {
  readonly account: AccountForm;
  /** Closed balance now. Before any trade, the base balance (Q96). */
  readonly balance: number;
  /** Equity now. With no open position it equals the balance. */
  readonly equity: number;
  /** Closed balance at the start of the firm's day. */
  readonly dayStartBalance: number;
  /** Your own day's start and lowest realised balance (the ledger's `ownDay`); omitted = the firm's day start and the balance now. */
  readonly ownDay?: { readonly startBalance: number; readonly lowBalance: number };
  /** Highest closed balance so far, for a max loss that trails the balance. */
  readonly highestBalance: number;
  /** Trading days so far. */
  readonly tradingDays: number;
  readonly now: Date;
  /** Your Risk per trade % (Settings → Risk), for buffers in R; null when it is off. */
  readonly maxRiskPct?: number | null;
  /** Open P&L typed for today (P0-5); used only where a limit is measured from equity. */
  readonly open?: OpenEntry | null;
}

const asLimit = (l: FirmLimitForm): FirmLimit => (l.mode === "pct" ? { kind: "pct", pct: l.value } : { kind: "amount", amount: l.value });

function row(result: FloorResult, equity: number, left: BufferResult | null, estimate = false): FloorRow {
  if (result.status !== "ok") return { state: result.status, floor: null, room: null, roomR: null, estimate: false };
  const status = floorStatus(equity, result.floor);
  // R left comes from core's buffer (never below zero), not worked out again here.
  return { state: status === "hit" ? "hit" : "clear", floor: result.floor, room: equity - result.floor, roomR: left?.status === "ok" ? left.r : null, estimate };
}

export function challengeView({ account, balance, equity: equityIn, dayStartBalance, ownDay, highestBalance, tradingDays: done, now, maxRiskPct, open: openIn }: ChallengeInput): ChallengeView {
  const r = account.rules;
  const base = account.baseBalance;
  // Open P&L applies only where a limit is measured from equity (P0-5); then it moves every floor's equity,
  // as the firm counts floating P&L on all of them.
  const openAsks = asksFor(r);
  const open = openAsks.length && openIn ? openIn : null;
  const anchors = open ? equityAnchors(open, { balance, dayStartBalance, highestBalance }, r) : null;
  const equity = anchors ? anchors.equity : equityIn;

  const target = r.profitTarget
    ? (() => {
        const end = profitTargetBalance(asLimit(r.profitTarget), base);
        const span = end - base;
        return { start: base, balance: end, progress: span > 0 ? (balance - base) / span : 0, reached: balance >= end };
      })()
    : null;

  // Equity-based anchors need live equity (Q94): without typed open P&L no anchor is passed, so core says "needs-equity".
  const dailyFloor = r.dailyLoss
    ? dailyLossFloor({ basis: r.dailyLoss.basis, limit: asLimit(r.dailyLoss), baseBalance: base, dayStartBalance, dayStartEquity: anchors?.dayStartEquity, highestEquityToday: anchors?.highestEquityToday })
    : null;
  const maxFloor = r.maxLoss
    ? r.maxLoss.kind === "static"
      ? maxLossFloor({ kind: "static", limit: asLimit(r.maxLoss), baseBalance: base })
      : r.maxLoss.trailingBase === "highest_balance"
        ? maxLossFloor({ kind: "trailing", trailingBase: "highest_balance", highestBalance, limit: asLimit(r.maxLoss), baseBalance: base })
        : maxLossFloor({ kind: "trailing", trailingBase: "highest_equity", highestEquity: anchors?.highestEquity, limit: asLimit(r.maxLoss), baseBalance: base })
    : null;
  const left = buffers({ dailyFloor, maxFloor, equity, maxRiskPct: maxRiskPct ?? null, balance });

  const daily = r.dailyLoss && dailyFloor
    ? {
        ...row(dailyFloor, equity, left.daily, anchors?.estimate.daily),
        resetTime: r.dailyLoss.resetTime,
        resetZone: r.dailyLoss.resetZone,
        firmDay: tradingDay(now, r.dailyLoss.resetTime, r.dailyLoss.resetZone).key,
      }
    : null;

  const maxLoss = r.maxLoss && maxFloor ? { ...row(maxFloor, equity, left.max, anchors?.estimate.max), kind: r.maxLoss.kind } : null;

  const tradingDays = r.minTradingDays !== undefined ? { done, minimum: r.minTradingDays, met: done >= r.minTradingDays } : null;

  return { balance, dayStartBalance, ownDay: ownDay ?? { startBalance: dayStartBalance, lowBalance: Math.min(balance, dayStartBalance) }, target, daily, maxLoss, tradingDays, empty: !target && !daily && !maxLoss && !tradingDays, today: left.today, oneR: left.oneR, riskPct: maxRiskPct, open: open && anchors ? { entry: open, equity: anchors.equity } : null, openAsks };
}

/**
 * R left, rounded down to one decimal so a buffer never overstates what fits (4.96 shows 4.9R).
 * Units of your Risk per trade (D3).
 */
export const rLeftText = (r: number): string => `${(Math.floor(r * 10 + 1e-9) / 10).toFixed(1)}R`;

/** A limit's size in money, for the card's label ("5% · $5,000"). */
export const limitInMoney = (limit: FirmLimitForm, base: number): number => limitAmount(asLimit(limit), base);

/** R still to make to a target, rounded up to one decimal so the distance is never understated (4.31 shows 4.4R). */
export const rToGoText = (r: number): string => `${(Math.ceil(r * 10 - 1e-9) / 10).toFixed(1)}R`;
