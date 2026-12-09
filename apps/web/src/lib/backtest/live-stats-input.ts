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
  /** Your Setups-kind categories (V1.2 P1); the one most used on these trades is the Setups section. */
  setupsCategories: readonly { readonly id: string; readonly label: string }[] = [],
): BtStatsInput {
  const trades = ids ? dataset.trades.filter((t) => ids.has(t.id)) : dataset.trades;
  const used = (id: string) => trades.filter((t) => t.tags.some((x) => x.category === id)).length;
  const setups = setupsCategories.map((c) => ({ c, n: used(c.id) })).sort((a, b) => b.n - a.n)[0]?.c;
  // Exit reasons from the same read as the trades they label (0032), so none is lost to a smaller read.
  const exits = new Map(dataset.trades.map((t) => [t.id, t.exitReason ?? null]));
  const excursions = new Map(dataset.trades.map((t) => [t.id, t.excursionR ?? null]));
  return {
    trades,
    ...(setups ? { setups: { id: setups.id, label: setups.label } } : {}),
    exitReasonOf: (id) => exits.get(id) ?? null,
    excursionOf: (id) => excursions.get(id) ?? null,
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
