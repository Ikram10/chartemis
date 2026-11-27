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
  activeGroups,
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
import { disciplineOf as sharedDisciplineOf, resultIn, ruleStats as sharedRuleStats, sectionIn, sectionRate as sharedSectionRate, type RuleStats as SharedRuleStats } from "@/lib/grading/figures";
import { STATED_REASONS } from "./system-data";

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

/** The fixtures.md failed-star reasons, on the first missed rule of each failed section. */
function fixtureReasons(t: FixtureTrade, model: TradingModel): Record<string, string> {
  const results = fixtureGrade(t, model);
  const sections = activeGroups(model).filter((g) => g.graded);
  const out: Record<string, string> = {};
  for (const [star, text] of Object.entries(STATED_REASONS[t.day] ?? {})) {
    const missed = sections[Number(star) - 1]?.rules.find((r) => results[r.id] === "missed");
    if (missed && text) out[missed.id] = text;
  }
  return out;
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
      reasons: fixtureReasons(trade, model),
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

export { resultIn, sectionIn };
/** A+ from a snapshot (Q17, Q79, Q80): every applicable section met, verdict ok. The fixture month has no data flag. */
export const isAPlusSnapshot = (s: GradeSnapshot) => s.verdict === "ok" && s.score.total > 0 && s.score.passed === s.score.total;

export type RuleStats = SharedRuleStats;

/** Per-rule figures from the fixture snapshots (lib/grading/figures, shared with the app). */
export const ruleStats = (templateKey: ModelTemplateKey | null): ReadonlyMap<string, RuleStats> => sharedRuleStats(gradedTrades(templateKey));

/** One graded section's pass rate over the fixture snapshots. */
export const sectionRate = (templateKey: ModelTemplateKey | null, groupId: string) => sharedSectionRate(gradedTrades(templateKey), groupId);

/** Discipline over a model's fixture snapshots (lib/grading/figures). */
export const disciplineOf = (templateKey: ModelTemplateKey | null) => sharedDisciplineOf(gradedTrades(templateKey));
