/**
 * The Models report (Phase 5C, Reports ▾ → Models and rules): per model and per rule, from each
 * graded trade's stored snapshot (non-negotiable 3: a model edit never changes a past figure).
 *
 * - A model's figures are over its rule-following trades; discretionary trades are left out (Q140).
 * - Discipline is pooled: sections passed ÷ sections decided (Q139).
 * - A rule's net, win rate and profit factor are over the trades that kept it (Q56); its follow
 *   rate is kept ÷ decided; its cost is (missed average − kept average) × misses (feature-parity
 *   "Rule cost"), on R as graded.
 * - A rule no longer in the model keeps its figures under its last text, marked so (Q-D).
 */
import { resultCounts, type AnalyticsTrade, type RuleKind } from "@chartemis/core";
import { disciplineOf, resultIn, ruleStats, type GradedItem } from "@/lib/grading/figures";
import { reportsFigures, type RepAmount } from "./figures";

export interface RuleReportLine {
  readonly id: string;
  readonly group: string;
  readonly text: string;
  readonly kind: RuleKind;
  /** Not in the model any more (archived, or its group archived): figures under its last text (Q-D). */
  readonly retired: boolean;
  /** Trades the rule was decided on (kept + missed, with an R as graded). */
  readonly applied: number;
  readonly kept: number;
  readonly missed: number;
  readonly followRatePct: number | null;
  /** Over the trades that kept it (Q56). */
  readonly keptNetR: number | null;
  readonly keptWinRatePct: number | null;
  readonly keptProfitFactor: number | null;
  readonly costR: number | null;
}

export interface ModelReportLine {
  readonly id: string;
  readonly name: string;
  readonly trades: number;
  readonly withR: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly net: RepAmount;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly expectancyR: number | null;
  readonly discipline: number | null;
  readonly graded: number;
  readonly rules: readonly RuleReportLine[];
}

export interface ModelInput {
  readonly id: string;
  readonly name: string;
  /** The model's trades (discretionary ones are left out here). */
  readonly trades: readonly AnalyticsTrade[];
  /** Its graded trades' snapshots (R as graded, the grade time). */
  readonly graded: readonly (GradedItem & { readonly breakevenR?: number })[];
  /** The ids of the rules in the model now; a rule outside it is "no longer in the model". Omit to mark none. */
  readonly current?: ReadonlySet<string>;
}

export function modelsReport(models: readonly ModelInput[], breakevenR: number): ModelReportLine[] {
  return models
    .map((m) => {
      const trades = m.trades.filter((t) => !t.discretionary);
      const graded = m.graded.filter((g) => !g.snapshot.discretionary);
      const f = reportsFigures({ trades, openingBalance: null, breakevenR });
      const stats = ruleStats(graded);
      // Rules in the order of the newest snapshot that has them, so retired rules follow the current ones.
      const order: { id: string; group: string; kind: RuleKind; at: string }[] = [];
      const seen = new Map<string, number>();
      for (const g of [...graded].sort((a, b) => (a.snapshot.gradedAt < b.snapshot.gradedAt ? 1 : -1)))
        for (const grp of g.snapshot.groups)
          for (const r of grp.rules) {
            if (r.kind === "info" || seen.has(r.id)) continue;
            seen.set(r.id, order.length);
            order.push({ id: r.id, group: grp.title, kind: r.kind, at: g.snapshot.gradedAt });
          }
      const rules = order.flatMap((o): RuleReportLine[] => {
        const s = stats.get(o.id);
        if (!s) return [];
        const keptR = graded.filter((g) => g.snapshot.r !== null && resultIn(g.snapshot, o.id) === "met").map((g) => ({ r: g.snapshot.r, breakevenR: g.breakevenR }));
        const c = resultCounts(keptR, breakevenR);
        return [
          {
            id: o.id,
            group: o.group,
            text: s.lastText,
            kind: o.kind,
            retired: m.current ? !m.current.has(o.id) : false,
            applied: s.applied,
            kept: s.kept,
            missed: s.missed,
            followRatePct: s.applied ? (s.kept / s.applied) * 100 : null,
            keptNetR: c.netR,
            keptWinRatePct: c.winRatePct,
            keptProfitFactor: c.profitFactor,
            costR: s.costR,
          },
        ];
      });
      return {
        id: m.id,
        name: m.name,
        trades: f.stats.trades,
        withR: f.stats.withR,
        wins: f.stats.wins,
        breakevens: f.stats.breakevens,
        losses: f.stats.losses,
        net: f.stats.net,
        winRatePct: f.stats.winRatePct,
        profitFactor: f.stats.profitFactor,
        expectancyR: f.stats.expectancyR,
        discipline: disciplineOf(graded).score,
        graded: graded.length,
        rules: [...rules.filter((r) => !r.retired), ...rules.filter((r) => r.retired)],
      };
    })
    .filter((m) => m.trades > 0 || m.graded > 0);
}
