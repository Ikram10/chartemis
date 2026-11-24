/**
 * The challenge widget's figures for one account (Phase 2C). Everything comes from the account's
 * own firm rules through core's limit maths (packages/core/src/accounts/limits.ts). Nothing here
 * adds a rule or a threshold.
 *
 * Q94 and Q96: before any trade, today's balance is the base balance, because a scaling plan changes
 * what the account holds. Equity-based floors need live equity, which Chartemis doesn't have yet,
 * so they say so instead of guessing.
 */

import { dailyLossFloor, floorStatus, limitAmount, maxLossFloor, profitTargetBalance, tradingDay, type FirmLimit, type FloorResult } from "@chartemis/core";
import type { AccountForm, FirmLimitForm } from "./model";

export type FloorState = "clear" | "hit" | "needs-equity" | "limit-above-base";

export interface FloorRow {
  readonly state: FloorState;
  /** The level equity must stay above. Null when it can't be worked out. */
  readonly floor: number | null;
  /** Equity minus the floor. Null when the floor is unknown. */
  readonly room: number | null;
}

export interface ChallengeView {
  /** The balance the floors and target are measured against. */
  readonly balance: number;
  readonly target: { readonly start: number; readonly balance: number; readonly progress: number; readonly reached: boolean } | null;
  readonly daily: (FloorRow & { readonly resetTime: string; readonly resetZone: string; readonly firmDay: string }) | null;
  readonly maxLoss: (FloorRow & { readonly kind: "static" | "trailing" }) | null;
  readonly tradingDays: { readonly done: number; readonly minimum: number; readonly met: boolean } | null;
  /** True when the account has no firm limit at all, so there is no widget to show. */
  readonly empty: boolean;
}

export interface ChallengeInput {
  readonly account: AccountForm;
  /** Closed balance now. Before any trade, the base balance (Q96). */
  readonly balance: number;
  /** Equity now. With no open position it equals the balance. */
  readonly equity: number;
  /** Closed balance at the start of the firm's day. */
  readonly dayStartBalance: number;
  /** Highest closed balance so far, for a max loss that trails the balance. */
  readonly highestBalance: number;
  /** Trading days so far. */
  readonly tradingDays: number;
  readonly now: Date;
}

const asLimit = (l: FirmLimitForm): FirmLimit => (l.mode === "pct" ? { kind: "pct", pct: l.value } : { kind: "amount", amount: l.value });

function row(result: FloorResult, equity: number): FloorRow {
  if (result.status !== "ok") return { state: result.status, floor: null, room: null };
  const status = floorStatus(equity, result.floor);
  return { state: status === "hit" ? "hit" : "clear", floor: result.floor, room: equity - result.floor };
}

export function challengeView({ account, balance, equity, dayStartBalance, highestBalance, tradingDays: done, now }: ChallengeInput): ChallengeView {
  const r = account.rules;
  const base = account.baseBalance;

  const target = r.profitTarget
    ? (() => {
        const end = profitTargetBalance(asLimit(r.profitTarget), base);
        const span = end - base;
        return { start: base, balance: end, progress: span > 0 ? (balance - base) / span : 0, reached: balance >= end };
      })()
    : null;

  // Equity-based anchors need live equity (Q94): no anchor is passed, so core says "needs-equity".
  const daily = r.dailyLoss
    ? {
        ...row(dailyLossFloor({ basis: r.dailyLoss.basis, limit: asLimit(r.dailyLoss), baseBalance: base, dayStartBalance }), equity),
        resetTime: r.dailyLoss.resetTime,
        resetZone: r.dailyLoss.resetZone,
        firmDay: tradingDay(now, r.dailyLoss.resetTime, r.dailyLoss.resetZone).key,
      }
    : null;

  const maxLoss = r.maxLoss
    ? {
        ...row(
          r.maxLoss.kind === "static"
            ? maxLossFloor({ kind: "static", limit: asLimit(r.maxLoss), baseBalance: base })
            : r.maxLoss.trailingBase === "highest_balance"
              ? maxLossFloor({ kind: "trailing", trailingBase: "highest_balance", highestBalance, limit: asLimit(r.maxLoss), baseBalance: base })
              : maxLossFloor({ kind: "trailing", trailingBase: "highest_equity", limit: asLimit(r.maxLoss), baseBalance: base }),
          equity,
        ),
        kind: r.maxLoss.kind,
      }
    : null;

  const tradingDays = r.minTradingDays !== undefined ? { done, minimum: r.minTradingDays, met: done >= r.minTradingDays } : null;

  return { balance, target, daily, maxLoss, tradingDays, empty: !target && !daily && !maxLoss && !tradingDays };
}

/** A limit's size in money, for the card's label ("5% · $5,000"). */
export const limitInMoney = (limit: FirmLimitForm, base: number): number => limitAmount(asLimit(limit), base);
