/**
 * Custom stats (Phase 5F): a condition over the trade sequence ("trades after 2 consecutive
 * losses") and the trades that meet it. Each account is its own sequence, in open order. Results
 * use each trade's own breakeven band; a breakeven or a trade with no R neither extends nor breaks a
 * run (as streaks do, feature-parity "Streaks").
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
export function matchSequence<T extends AnalyticsTrade & { readonly accountId?: string }>(
  trades: readonly T[],
  condition: SequenceCondition,
  breakevenR: number = DEFAULT_BREAKEVEN_R,
): { readonly matching: T[]; readonly rest: T[] } {
  const byAccount = new Map<string, T[]>();
  for (const t of trades) {
    const k = t.accountId ?? "";
    byAccount.set(k, [...(byAccount.get(k) ?? []), t]);
  }
  const hit = new Set<T>();
  for (const list of byAccount.values()) {
    const seq = [...list].sort((a, b) => a.openedAt.getTime() - b.openedAt.getTime() || a.closedAt.getTime() - b.closedAt.getTime());
    let runWant: TradeResult | null = null;
    let run = 0;
    const perDay = new Map<string, number>();
    for (let i = 0; i < seq.length; i++) {
      const t = seq[i]!;
      const prev = seq[i - 1];
      const nthToday = (perDay.get(t.opened.day) ?? 0) + 1;
      perDay.set(t.opened.day, nthToday);
      switch (condition.kind) {
        case "after-losses":
          if (runWant === "loss" && run >= condition.n) hit.add(t);
          break;
        case "after-wins":
          if (runWant === "win" && run >= condition.n) hit.add(t);
          break;
        case "after-loss-same-day":
          if (seq.slice(0, i).some((p) => p.opened.day === t.opened.day && tradeResult(p.r, p.breakevenR ?? breakevenR) === "loss")) hit.add(t);
          break;
        case "nth-of-day":
          if (nthToday >= condition.n) hit.add(t);
          break;
        case "after-rule-break":
          if (prev?.ruleBreak) hit.add(t);
          break;
      }
      const r = tradeResult(t.r, t.breakevenR ?? breakevenR);
      if (r === "win" || r === "loss") {
        run = r === runWant ? run + 1 : 1;
        runWant = r;
      }
    }
  }
  return { matching: trades.filter((t) => hit.has(t)), rest: trades.filter((t) => !hit.has(t)) };
}
