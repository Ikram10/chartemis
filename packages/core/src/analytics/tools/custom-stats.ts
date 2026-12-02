/**
 * Custom stats (Phase 5F): a condition over the trade sequence ("trades after 2 consecutive
 * losses") and the trades that meet it.
 *
 * - Each account is its own sequence.
 * - **Only what was known:** for a trade, a run, a same-day loss or a rule break counts only from
 *   trades of that account that had **closed by the time it opened** (rules-auditor, 1 Dec), so a
 *   trade opened while a loser was still open is not "after a loss".
 * - Results use each trade's own breakeven band; a breakeven or a trade with no R neither extends nor
 *   breaks a run (as streaks do, feature-parity "Streaks"). "After N" means at least N in a row.
 */

import { DEFAULT_BREAKEVEN_R } from "../../trade/r";
import { tradeResult, type TradeResult } from "../../stats/result";
import type { AnalyticsTrade } from "../trade";

export type SequenceCondition =
  | { readonly kind: "after-losses"; readonly n: number }
  | { readonly kind: "after-wins"; readonly n: number }
  | { readonly kind: "after-loss-same-day" }
  | { readonly kind: "nth-of-day"; readonly n: number }
  | { readonly kind: "after-rule-break" };

export const SEQUENCE_CONDITIONS = ["after-losses", "after-wins", "after-loss-same-day", "nth-of-day", "after-rule-break"] as const;

/** The trades meeting the condition, and the rest, both in the input's order. */
export function matchSequence<T extends AnalyticsTrade & { readonly accountId: string }>(
  trades: readonly T[],
  condition: SequenceCondition,
  breakevenR: number = DEFAULT_BREAKEVEN_R,
): { readonly matching: T[]; readonly rest: T[] } {
  const byAccount = new Map<string, T[]>();
  for (const t of trades) {
    const list = byAccount.get(t.accountId);
    if (list) list.push(t);
    else byAccount.set(t.accountId, [t]);
  }
  const hit = new Set<T>();
  for (const list of byAccount.values()) {
    const byOpen = [...list].sort((a, b) => a.openedAt.getTime() - b.openedAt.getTime() || a.closedAt.getTime() - b.closedAt.getTime());
    const byClose = [...list].sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime() || a.openedAt.getTime() - b.openedAt.getTime());
    // What had closed by each open: walked forward with one pointer over the closes.
    let next = 0;
    let runWant: TradeResult | null = null;
    let run = 0;
    let last: T | null = null;
    const lossDays = new Set<string>();
    const opensPerDay = new Map<string, number>();
    for (const t of byOpen) {
      while (next < byClose.length && byClose[next]!.closedAt.getTime() <= t.openedAt.getTime()) {
        const c = byClose[next++]!;
        const r = tradeResult(c.r, c.breakevenR ?? breakevenR);
        if (r === "win" || r === "loss") {
          run = r === runWant ? run + 1 : 1;
          runWant = r;
        }
        if (r === "loss") lossDays.add(c.opened.day);
        last = c;
      }
      const nth = (opensPerDay.get(t.opened.day) ?? 0) + 1;
      opensPerDay.set(t.opened.day, nth);
      const meets =
        condition.kind === "after-losses"
          ? runWant === "loss" && run >= condition.n
          : condition.kind === "after-wins"
            ? runWant === "win" && run >= condition.n
            : condition.kind === "after-loss-same-day"
              ? lossDays.has(t.opened.day)
              : condition.kind === "nth-of-day"
                ? nth >= condition.n
                : last?.ruleBreak === true;
      if (meets) hit.add(t);
    }
  }
  return { matching: trades.filter((t) => hit.has(t)), rest: trades.filter((t) => !hit.has(t)) };
}
