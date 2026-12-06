/**
 * An account's realised equity path up to a moment, for the drawdown rule (Q87: realised equity in
 * Phase 4, no prices). It follows the ledger's rules: a payout lowers the balance and the peak by the
 * same amount, so it never reads as a drawdown (Q86); a reset starts the path again at the start
 * balance (Q81); fees never change it. Pure, so it is tested on its own.
 */
import { drawdownRiskState, type DrawdownRule } from "@chartemis/core";

export interface EquityEvent {
  /** Trades at their close; transactions at the start of their date (as the ledger). */
  readonly at: number;
  readonly kind: "trade" | "payout" | "reset" | "fee";
  /** A trade's net, or a payout's amount (positive). */
  readonly amount: number;
}

/** A ledger's steps (core `ledgerSteps`: each event with the balance after it) as equity events. */
export function equityEventsOf(start: number, steps: readonly { readonly at: number; readonly kind: "trade" | "payout" | "reset"; readonly balance: number }[]): EquityEvent[] {
  let prev = start;
  return steps.map((step) => {
    const e: EquityEvent =
      step.kind === "reset"
        ? { at: step.at, kind: "reset", amount: 0 }
        : step.kind === "payout"
          ? { at: step.at, kind: "payout", amount: prev - step.balance }
          : { at: step.at, kind: "trade", amount: step.balance - prev };
    prev = step.balance;
    return e;
  });
}

/** The balance after each event before `before`, starting at `start`. */
export function equityPath(start: number, events: readonly EquityEvent[], before: number): number[] {
  // On one instant a payout counts before a reset, as the ledger (Q127); trades after transactions.
  const order = { payout: 0, reset: 1, fee: 2, trade: 3 } as const;
  const sorted = events.filter((e) => e.at < before).sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind]);
  let path = [start];
  for (const e of sorted) {
    const last = path[path.length - 1]!;
    if (e.kind === "trade") path.push(last + e.amount);
    else if (e.kind === "payout") path = path.map((p) => p - e.amount);
    else if (e.kind === "reset") path = [start];
  }
  return path;
}

/** The balance just before `before` (the last point of the path): what a trade opened then is sized and checked on (Q183). */
export function balanceBefore(start: number, events: readonly EquityEvent[], before: number): number {
  const path = equityPath(start, events, before);
  return path[path.length - 1]!;
}

/** Whether the drawdown rule has cut risk at that moment; false when the rule is off or the path can't be read. */
export function reducedRiskAt(start: number, events: readonly EquityEvent[], before: number, rule: DrawdownRule | null): boolean {
  if (!rule) return false;
  const path = equityPath(start, events, before);
  if (path.some((p) => !(p > 0))) return false;
  return drawdownRiskState(path, rule).reducedRisk;
}
