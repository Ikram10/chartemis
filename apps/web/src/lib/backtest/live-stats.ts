import "server-only";
import { ruleHash } from "@chartemis/core";
import type { Dataset } from "@/lib/analytics/dataset";
import type { SavedLibrary } from "@/lib/models/mapping";
import type { BacktestTrade } from "./figures";
import { liveStatsInput } from "./live-stats-input";

/**
 * The live Stats tab's input (Phase 6C-i): the backtest dataset's trades and grades (`loadDataset`
 * with a backtest scope), your models' present rules (Q-D), and each graded trade's rule set from its
 * full stored snapshot (`loadBacktest`), so a session graded across a model edit says so (Q194).
 */
export function statsInputOf(dataset: Dataset, library: SavedLibrary, backtestTrades: readonly BacktestTrade[], ids?: ReadonlySet<string>, wholeSession = false) {
  const sets = new Map<string, string>();
  for (const t of backtestTrades) {
    if (!t.snapshot) continue;
    try {
      sets.set(t.id, `${t.snapshot.model.id}:${ruleHash(t.snapshot)}`);
    } catch {
      // An unreadable snapshot has no rule set; it is never counted as one.
    }
  }
  // Every active Setups-kind category: the one most used on the set's trades names the section.
  const setups = library.library.filter((c) => c.kind === "setups" && !c.archived).map((c) => ({ id: c.id, label: c.label }));
  return liveStatsInput(dataset, library.entries.map((e) => e.model), (id) => sets.get(id) ?? null, ids, wholeSession, setups);
}
