/**
 * The live Reports figures (Phase 5C-ii) from the analytics dataset and the ledgers, through the same
 * builders as the lab (`reportsFigures`, `tagReportFigures`, `modelsReport`). Pure, so the fixture
 * month can run through it in tests.
 *
 * - The trades are the dataset narrowed by the URL: live, closed, on the selected accounts less
 *   backtest ones (Q125); missed and sample trades never reach it.
 * - Money and % need one currency (Q93): with mixed currencies `startBalance` is null and every
 *   balance figure (drawdown, daily drawdown) is left out.
 * - The Models report reads each graded trade's stored snapshot only (non-negotiable 3).
 */
import type { RealisedTrade, TradingModel } from "@chartemis/core";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import type { LiveBalances } from "@/lib/dashboard/live-figures";
import { reportsFigures, tagReportFigures, type ReportsFigures, type RepTagReport, type TagReportSpec } from "./figures";
import { modelsReport, type ModelReportLine } from "./models";

export interface LiveReportsOptions {
  /** Each trade's fills; null (a failed read) counts each trade whole at its close. */
  readonly fills?: ReadonlyMap<string, RealisedTrade> | null;
  /** The user's daily stop, ≤ 0; null when off. */
  readonly dailyStopPct?: number | null;
  /**
   * A filter other than dates is on: the daily drawdown is left out, since a day's starting balance
   * counts every trade that day and the dip only these (rules-auditor, 30 Nov), as the balance line is.
   */
  readonly filtered?: boolean;
  /** Days with a journal entry in the range; omit when the journal couldn't be read. */
  readonly loggedDays?: number;
}

export function liveReportsFigures(trades: readonly LiveTrade[], balances: LiveBalances, { fills = null, filtered = false, dailyStopPct = null, loggedDays }: LiveReportsOptions = {}): ReportsFigures {
  return reportsFigures({
    trades,
    ...(fills ? { fills } : {}),
    openingBalance: balances.openingBalance,
    drawdownFrom: balances.drawdownFrom,
    ...(balances.balanceBefore && !filtered ? { dayStartBalance: balances.balanceBefore } : {}),
    dailyStopPct,
    ...(loggedDays !== undefined ? { loggedDays } : {}),
    breakevenR: balances.breakevenR,
  });
}

/** One tag report; undefined for a category the menu doesn't offer. */
export function liveTagReport(trades: readonly LiveTrade[], categories: readonly TagReportSpec[], categoryId: string, breakevenR: number): RepTagReport | undefined {
  const spec = categories.find((c) => c.id === categoryId);
  return spec ? tagReportFigures(trades, spec, breakevenR) : undefined;
}

/**
 * Per model: its trades in the set and the grades they were given against it (a re-grade to another
 * model moves a grade with it). Rules still in the model are current; the rest are "no longer in the
 * model" (Q-D). Models with no trade and no grade in the set are left out.
 */
export function liveModelsReport(dataset: Pick<Dataset, "grades">, trades: readonly LiveTrade[], models: readonly TradingModel[], breakevenR: number): ModelReportLine[] {
  return modelsReport(
    models.map((m) => ({
      id: m.id,
      name: m.name,
      trades: trades.filter((t) => t.model === m.id),
      // Each grade carries its trade's own breakeven band (the kept-rule win rate and PF).
      graded: trades.flatMap((t) => {
        const g = dataset.grades.get(t.id);
        return g && g.snapshot.model.id === m.id ? [{ ...g, breakevenR: t.breakevenR }] : [];
      }),
      current: new Set(m.groups.filter((g) => !g.archived).flatMap((g) => g.rules.filter((r) => !r.archived).map((r) => r.id))),
    })),
    breakevenR,
  );
}
