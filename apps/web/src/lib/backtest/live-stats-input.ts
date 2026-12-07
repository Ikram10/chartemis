import type { TradingModel } from "@chartemis/core";
import type { Dataset } from "@/lib/analytics/dataset";
import type { BtStatsInput } from "./stats";

/** The breakeven band the accounts share (Q70), else ±0.1R; each trade still carries its own. */
export function sharedBreakeven(accounts: readonly { readonly breakevenR: number }[]): number {
  const bands = new Set(accounts.map((a) => a.breakevenR));
  return bands.size === 1 ? [...bands][0]! : 0.1;
}

/**
 * The Stats input from a backtest dataset (pure, so tested without a database): its trades (or the
 * ones in `ids`, a rule set), their stored grades, each model's present rules (Q-D), your sessions and
 * windows in your order, and each trade's rule set.
 */
export function liveStatsInput(
  dataset: Pick<Dataset, "trades" | "grades" | "accounts" | "sources">,
  models: readonly Pick<TradingModel, "id" | "name" | "groups">[],
  ruleSetOf: (tradeId: string) => string | null,
  ids?: ReadonlySet<string>,
  /** A session's Stats with one rule set picked: "All N logged" still counts the whole session. */
  wholeSession = false,
): BtStatsInput {
  return {
    trades: ids ? dataset.trades.filter((t) => ids.has(t.id)) : dataset.trades,
    ...(ids && wholeSession ? { allTrades: dataset.trades } : {}),
    grades: dataset.grades,
    models: models.map((m) => ({
      id: m.id,
      name: m.name,
      current: new Set(m.groups.filter((g) => !g.archived).flatMap((g) => g.rules.filter((r) => !r.archived).map((r) => r.id))),
    })),
    breakevenR: sharedBreakeven(dataset.accounts),
    sessionLabels: dataset.sources.sessions,
    windowLabels: dataset.sources.windows,
    ruleSetOf,
  };
}
