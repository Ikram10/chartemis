import { shownSign } from "@/lib/format";
import type { ModelReportLine } from "@/lib/reports/models";

/**
 * The Dashboard's rule cost card (V1.1 P1-12, F11): the three rules costing the most R this month,
 * from the Models report's rule figures (each grade's stored snapshot, non-negotiable 3), so the
 * card and Reports → Models and rules always agree.
 *
 * - Rule cost = (missed average − kept average) × misses, in R (feature-parity "Rule cost"); a cost
 *   is negative. Only rules whose cost shows as below 0.00R count, worst first.
 * - Discretionary trades are left out, as the Models report leaves them out (Q140).
 * - A rule no longer in the model keeps its last text and says so (Q-D).
 */
export interface CostlyRule {
  readonly modelId: string;
  readonly modelName: string;
  readonly ruleId: string;
  readonly text: string;
  readonly retired: boolean;
  readonly costR: number;
  readonly missed: number;
  /** Graded trades the rule was decided on: the sample the cost stands on. */
  readonly applied: number;
}

export function costlyRules(models: readonly ModelReportLine[], limit = 3): CostlyRule[] {
  return models
    .flatMap((m) =>
      m.rules.flatMap((r): CostlyRule[] =>
        r.costR !== null && shownSign(r.costR) < 0
          ? [{ modelId: m.id, modelName: m.name, ruleId: r.id, text: r.text, retired: r.retired, costR: r.costR, missed: r.missed, applied: r.applied }]
          : [],
      ),
    )
    .sort((a, b) => a.costR - b.costR || b.missed - a.missed || (a.ruleId < b.ruleId ? -1 : 1))
    .slice(0, limit);
}
