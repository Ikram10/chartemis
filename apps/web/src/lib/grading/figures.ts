/**
 * Figures from graded trades, read from each trade's own snapshot (CLAUDE.md non-negotiable 3: a
 * model edit never changes a past grade). Pure, so the lab (fixture snapshots) and the app (stored
 * reviews) share them. R is the trade's R as graded (`snapshot.r`), never a later figure.
 */
import type { GradeSnapshot } from "@chartemis/core";

/** What rule figures read of a stored grade (its sections and rules as graded, R as graded, when). */
export interface GradedItem {
  readonly snapshot: Pick<GradeSnapshot, "groups" | "r" | "gradedAt" | "discretionary"> & { readonly model: Pick<GradeSnapshot["model"], "id"> };
}

/** A snapshot's result for one rule, by id: "met", "missed", "na" or "undecided"; undefined when the rule wasn't in it. */
export function resultIn(snapshot: Pick<GradeSnapshot, "groups">, ruleId: string) {
  for (const g of snapshot.groups) for (const r of g.rules) if (r.id === ruleId) return r.result;
  return undefined;
}

/** A graded section's status in a snapshot: passed, failed, open, or none (no rule applied). */
export function sectionIn(snapshot: Pick<GradeSnapshot, "groups">, groupId: string): "passed" | "failed" | "open" | "none" | undefined {
  const g = snapshot.groups.find((x) => x.id === groupId);
  if (!g || !g.graded) return undefined;
  const applicable = g.rules.filter((r) => r.result !== "na");
  if (!applicable.length) return "none";
  if (applicable.some((r) => r.result === "missed")) return "failed";
  if (applicable.some((r) => r.result === "undecided")) return "open";
  return "passed";
}

export interface RuleStats {
  /** Graded trades the rule was decided on (kept + missed). */
  readonly applied: number;
  readonly kept: number;
  readonly missed: number;
  /** Average net R of the trades that kept it, and of those that missed it. */
  readonly keptAvgR: number | null;
  readonly missedAvgR: number | null;
  /**
   * Rule cost: (missed average − kept average) × misses, in R. The rule's own kept trades are the
   * baseline (ux-review L3; feature-parity "Rule cost"). Null when either side is empty.
   */
  readonly costR: number | null;
  /** The rule's text as last graded (its newest snapshot), for a rule no longer in the model (Q-D). */
  readonly lastText: string;
}

const avg = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Per-rule figures, by rule id (archived and reworded rules keep theirs, Q-D). Trades with no R as graded are left out. */
export function ruleStats(graded: readonly GradedItem[]): ReadonlyMap<string, RuleStats> {
  const withR = graded.filter((g) => g.snapshot.r !== null);
  const texts = new Map<string, { text: string; at: string }>();
  for (const g of graded)
    for (const x of g.snapshot.groups)
      for (const r of x.rules) {
        const seen = texts.get(r.id);
        if (!seen || g.snapshot.gradedAt >= seen.at) texts.set(r.id, { text: r.text, at: g.snapshot.gradedAt });
      }
  const out = new Map<string, RuleStats>();
  for (const [id, { text }] of texts) {
    const keptR = withR.filter((g) => resultIn(g.snapshot, id) === "met").map((g) => g.snapshot.r!);
    const missedR = withR.filter((g) => resultIn(g.snapshot, id) === "missed").map((g) => g.snapshot.r!);
    const keptAvgR = avg(keptR);
    const missedAvgR = avg(missedR);
    out.set(id, {
      applied: keptR.length + missedR.length,
      kept: keptR.length,
      missed: missedR.length,
      keptAvgR,
      missedAvgR,
      costR: keptAvgR !== null && missedAvgR !== null ? (missedAvgR - keptAvgR) * missedR.length : null,
      lastText: text,
    });
  }
  return out;
}

/** One graded section's pass rate: passed ÷ decided (sections that didn't apply, or aren't decided, are left out). */
export function sectionRate(graded: readonly GradedItem[], groupId: string): { passed: number; decided: number } {
  const statuses = graded.map((g) => sectionIn(g.snapshot, groupId));
  const passed = statuses.filter((s) => s === "passed").length;
  return { passed, decided: passed + statuses.filter((s) => s === "failed").length };
}

/**
 * Discipline over graded trades (18 Nov: the five star pass rates over the reviewed trades, pooled):
 * every graded section of every graded trade counts once, so the score is sections passed ÷ sections
 * decided, in %. With five sections decided on every trade it equals the mean of the five pass rates
 * (fixture month: 91). A section no rule applied to, or one left open, is left out. Models with
 * different sections pool the same way. Null when no graded section was decided (a model on the
 * rules basis has none).
 */
export function disciplineOf(graded: readonly { readonly snapshot: Pick<GradeSnapshot, "groups" | "discretionary"> }[]): { score: number | null; graded: number } {
  if (!graded.length) return { score: null, graded: 0 };
  let passed = 0;
  let decided = 0;
  // Discretionary trades are shown apart from rule-following ones (Q101): they never move Discipline.
  for (const g of graded.filter((x) => !x.snapshot.discretionary))
    for (const x of g.snapshot.groups) {
      const s = sectionIn(g.snapshot, x.id);
      if (s === "passed") passed++;
      if (s === "passed" || s === "failed") decided++;
    }
  return { score: decided ? (passed / decided) * 100 : null, graded: graded.length };
}
