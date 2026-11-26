/**
 * 3R-i-b lab data: the fixture month graded with the model templates (fixtures only, no
 * database). Shared by the new Models lab screens and the equivalence test.
 *
 * Each reviewed fixture trade is graded ONCE, against its template as it stood, and keeps a
 * GradeSnapshot (3R decision "History", CLAUDE.md non-negotiable 3). Every figure on the screens
 * reads those snapshots by rule id, so editing a model in the lab never changes a past grade, and
 * an archived rule keeps its figures (Q-D). A rule added later has no history yet.
 */
import {
  activeRules,
  isBreakeven,
  modelTemplate,
  riskPctOf,
  snapshotOf,
  TAG_LIBRARY_TEMPLATE,
  type GradeSnapshot,
  type ModelTemplateKey,
  type Outcome,
  type RuleResults,
  type TradingModel,
} from "@chartemis/core";
import { FIXTURE_TRADES, type FixtureTrade } from "./fixtures";
import type { ModelSlug } from "./models-data";

/** Template key ↔ the lab's model slug (icons and the existing stats). */
export const SLUG_OF_TEMPLATE: Readonly<Record<ModelTemplateKey, ModelSlug>> = { slq: "slq", smc: "traditional-smc", "smc-2-0": "smc-2-0" };
export const TEMPLATE_OF_FIXTURE: Readonly<Record<FixtureTrade["model"], ModelTemplateKey>> = { SLQ: "slq", "Traditional SMC": "smc", "SMC 2.0": "smc-2-0" };

export const outcomeOf = (r: number): Outcome => (isBreakeven(r) ? "breakeven" : r > 0 ? "winner" : "loser");

/** The rule each failed star missed, from the fixtures.md "Failed-star reasons" (rules-auditor, 25 Nov). */
export const MISSED_BY_DAY: Readonly<Record<string, readonly string[]>> = {
  "2 Nov": ["slq.s5.no-early-exit"],
  "3 Nov": ["slq.s2.v2-m5-manipulation", "slq.s4.limit-order"],
  "11 Nov": ["slq.s5.no-be-before-target"],
  "16 Nov": ["slq.s2.dxy-confirmed"],
};
const SLQ_V2 = ["slq frankfurt sweep asia", "slq lull sweep london"];
const SLQ_LONDON = ["slq london sweep asia", "slq frankfurt sweep asia"];

/**
 * A fixture trade's grade under a model built from its template: its failed-star reasons missed,
 * the SLQ rules for the other variation or session marked "na", every other active rule met.
 */
export function fixtureGrade(t: FixtureTrade, model: TradingModel): RuleResults {
  const results: Record<string, "met" | "missed" | "na"> = {};
  for (const { rule } of activeRules(model)) if (rule.kind !== "info" && rule.id.startsWith(`${TEMPLATE_OF_FIXTURE[t.model]}.`)) results[rule.id] = "met";
  if (TEMPLATE_OF_FIXTURE[t.model] === "slq") {
    if (!SLQ_V2.includes(t.setup)) results["slq.s2.v2-m5-manipulation"] = "na";
    results[SLQ_LONDON.includes(t.setup) ? "slq.s5.ny-fixed-2r" : "slq.s5.london-profit-plan"] = "na";
  }
  for (const id of MISSED_BY_DAY[t.day] ?? []) if (id in results) results[id] = "missed";
  return results;
}

const TAG_VALUE = new Map(TAG_LIBRARY_TEMPLATE.flatMap((c) => c.tags.map((t) => [t.id, t.value] as const)));

export interface GradedTrade {
  readonly trade: FixtureTrade;
  readonly snapshot: GradeSnapshot;
}

/** The fixture month, graded once per trade against its unedited template (computed on first use). */
const SNAPSHOTS = new Map<ModelTemplateKey, readonly GradedTrade[]>();
function snapshotsFor(key: ModelTemplateKey): readonly GradedTrade[] {
  const cached = SNAPSHOTS.get(key);
  if (cached) return cached;
  const model = modelTemplate(key);
  const graded = FIXTURE_TRADES.filter((t) => t.stars !== null && TEMPLATE_OF_FIXTURE[t.model] === key).map((trade) => ({
    trade,
    snapshot: snapshotOf({
      model,
      results: fixtureGrade(trade, model),
      outcome: outcomeOf(trade.r),
      discretionary: false,
      gradedAt: trade.closedAt,
      riskCapPct: 1,
      riskPct: riskPctOf(trade.risk, trade.balanceAfter - trade.net),
      r: trade.r,
      tagValue: (id) => TAG_VALUE.get(id) ?? id,
    }),
  }));
  SNAPSHOTS.set(key, graded);
  return graded;
}

/** The graded trades of a model created from a template (its own fixture trades), else none. */
export const gradedTrades = (templateKey: ModelTemplateKey | null): readonly GradedTrade[] => (templateKey ? snapshotsFor(templateKey) : []);

/** A snapshot's result for one rule, by id: "met", "missed", "na" or "undecided"; undefined when the rule wasn't in it. */
export function resultIn(snapshot: GradeSnapshot, ruleId: string) {
  for (const g of snapshot.groups) for (const r of g.rules) if (r.id === ruleId) return r.result;
  return undefined;
}

/** A graded section's status in a snapshot: passed, failed, open, or none (no rule applied). */
export function sectionIn(snapshot: GradeSnapshot, groupId: string): "passed" | "failed" | "open" | "none" | undefined {
  const g = snapshot.groups.find((x) => x.id === groupId);
  if (!g || !g.graded) return undefined;
  const applicable = g.rules.filter((r) => r.result !== "na");
  if (!applicable.length) return "none";
  if (applicable.some((r) => r.result === "missed")) return "failed";
  if (applicable.some((r) => r.result === "undecided")) return "open";
  return "passed";
}

/** A+ from a snapshot (Q17, Q79, Q80): every applicable section met, verdict ok. The fixture month has no data flag. */
export const isAPlusSnapshot = (s: GradeSnapshot) => s.verdict === "ok" && s.score.total > 0 && s.score.passed === s.score.total;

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
   * baseline (ux-review L3 "cost vs when kept"; feature-parity "Rule cost"). Null when either side is empty.
   */
  readonly costR: number | null;
}

const avg = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Per-rule figures from the snapshots, by rule id (archived rules keep theirs; new rules have none). */
export function ruleStats(templateKey: ModelTemplateKey | null): ReadonlyMap<string, RuleStats> {
  const graded = gradedTrades(templateKey);
  const ids = new Set(graded.flatMap((g) => g.snapshot.groups.flatMap((x) => x.rules.map((r) => r.id))));
  const out = new Map<string, RuleStats>();
  for (const id of ids) {
    const keptR = graded.filter((g) => resultIn(g.snapshot, id) === "met").map((g) => g.trade.r);
    const missedR = graded.filter((g) => resultIn(g.snapshot, id) === "missed").map((g) => g.trade.r);
    const keptAvgR = avg(keptR);
    const missedAvgR = avg(missedR);
    out.set(id, {
      applied: keptR.length + missedR.length,
      kept: keptR.length,
      missed: missedR.length,
      keptAvgR,
      missedAvgR,
      costR: keptAvgR !== null && missedAvgR !== null ? (missedAvgR - keptAvgR) * missedR.length : null,
    });
  }
  return out;
}

/** One graded section's pass rate: passed ÷ decided (sections that didn't apply, or aren't decided, are left out). */
export function sectionRate(templateKey: ModelTemplateKey | null, groupId: string): { passed: number; decided: number } {
  const statuses = gradedTrades(templateKey).map((g) => sectionIn(g.snapshot, groupId));
  const passed = statuses.filter((s) => s === "passed").length;
  return { passed, decided: passed + statuses.filter((s) => s === "failed").length };
}

/**
 * Discipline over a model's graded trades: the mean of each graded section's pass rate (passed ÷
 * decided), in %; a section with nothing decided is left out of the mean. Null with no graded
 * section (a rules-basis model: open choice for Ikram).
 */
export function disciplineOf(templateKey: ModelTemplateKey | null): { score: number | null; graded: number } {
  const graded = gradedTrades(templateKey);
  if (!graded.length) return { score: null, graded: 0 };
  const sectionIds = graded[0]!.snapshot.groups.filter((g) => g.graded).map((g) => g.id);
  const rates = sectionIds
    .map((id) => sectionRate(templateKey, id))
    .filter((r) => r.decided > 0)
    .map((r) => r.passed / r.decided);
  return { score: rates.length ? (rates.reduce((a, b) => a + b, 0) / rates.length) * 100 : null, graded: graded.length };
}
