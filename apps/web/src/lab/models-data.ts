/**
 * Models lab data (Ikram, 21 Nov 2026). SLQ, Traditional SMC and SMC 2.0 are separate top-level
 * strategies, labelled "Models" in the UI; the rows below are shaped like the `strategies`,
 * `strategy_versions`, `rubric_criteria`, `auto_fail_rules` and `tags` tables of master-plan §4.
 *
 * The Rules tab is the model's rubric (audit_rubric §1), one rule per star, plus the automatic
 * fails that apply to the model. No other rule is shown, because the docs define none.
 */

import {
  automaticFailsFor,
  RUBRIC_CRITERIA,
  RUBRIC_STARS,
  RULES,
  TAXONOMY,
  type AutomaticFail,
  type ModelId,
  type StarNumber,
  type Tag,
} from "@chartemis/core";
import { MODEL_VERSION_ID, type FixtureModel } from "./fixtures";
import { LAB_USER_ID } from "./notebook-data";
import { dayResult, reportStats, tagReport, type ReportStats, type TagRowStats } from "./reports-data";
import { MODEL_ID } from "./trade-page-data";
import { periodStats, TRADE_ROWS, type PeriodStats, type TradeRow } from "./trades-data";

export type ModelSlug = "slq" | "traditional-smc" | "smc-2-0";

/** Detail tabs that have their own path segment; Overview is the bare model path. */
export const MODEL_TAB_SEGMENTS = ["rules", "taxonomy", "trades", "missed", "notes", "versions"] as const;
export type ModelTabSegment = (typeof MODEL_TAB_SEGMENTS)[number];

/** A `strategies` row. One per model. */
export interface StrategyRow {
  readonly id: ModelSlug;
  readonly userId: string;
  readonly name: FixtureModel;
  readonly modelId: ModelId;
  readonly status: "active" | "archived";
  readonly currentVersionId: string;
}

/** A `strategy_versions` row. */
export interface StrategyVersionRow {
  readonly id: string;
  readonly userId: string;
  readonly strategyId: ModelSlug;
  readonly version: number;
  /** The day the rubric and taxonomy it carries were last changed (taxonomy 2026-11-18.1). */
  readonly publishedAt: string;
  readonly rubricVersion: string;
  readonly taxonomyVersion: string;
  readonly rulesVersion: string;
}

const NAMES: Readonly<Record<ModelSlug, FixtureModel>> = { slq: "SLQ", "traditional-smc": "Traditional SMC", "smc-2-0": "SMC 2.0" };
export const MODEL_SLUGS: readonly ModelSlug[] = ["slq", "traditional-smc", "smc-2-0"];
export const slugOfModel = (model: FixtureModel): ModelSlug => MODEL_SLUGS.find((s) => NAMES[s] === model)!;
const slugOfModelId = (id: string): ModelSlug | undefined => MODEL_SLUGS.find((s) => MODEL_ID[NAMES[s]] === id);

export const STRATEGIES: readonly StrategyRow[] = MODEL_SLUGS.map((id) => ({
  id,
  userId: LAB_USER_ID,
  name: NAMES[id],
  modelId: MODEL_ID[NAMES[id]],
  status: "active",
  currentVersionId: MODEL_VERSION_ID[NAMES[id]],
}));

export const STRATEGY_VERSIONS: readonly StrategyVersionRow[] = STRATEGIES.map((s) => ({
  id: s.currentVersionId,
  userId: LAB_USER_ID,
  strategyId: s.id,
  version: 1,
  publishedAt: "2026-11-18",
  // Pinned like the taxonomy: version 1 was graded on rubric v3.4 (Q102 bumped the doc to v3.5 on 24 Nov).
  rubricVersion: "v3.4",
  // Pinned: version 1 was published on these (non-negotiable 3, Q57). Never follow the live constants.
  taxonomyVersion: "2026-11-18.1",
  rulesVersion: "2026-11-18.1",
}));

export const strategyBySlug = (slug: string) => STRATEGIES.find((s) => s.id === slug);
export const rowsOf = (slug: ModelSlug): TradeRow[] => TRADE_ROWS.filter((r) => r.fixture.model === NAMES[slug]);

/* -------------------------------------------------------------------- stats -------------------------------------------------------------------- */

export interface ModelStats extends ReportStats {
  /** Winning days over days traded with this model; a day's result is its summed net R (±0.1R, Q46). */
  readonly dayWinRatePct: number | null;
  readonly days: number;
  /** Missed trades: the fixtures have no trade type yet, so none can be counted. */
  readonly missed: number;
}

export function modelStats(slug: ModelSlug): ModelStats {
  const rows = rowsOf(slug);
  const byDay = new Map<string, number[]>();
  for (const r of rows) byDay.set(r.fixture.day, [...(byDay.get(r.fixture.day) ?? []), r.fixture.r]);
  const days = [...byDay.values()].map(dayResult);
  return {
    ...reportStats(rows),
    dayWinRatePct: days.length ? (days.filter((d) => d === "win").length / days.length) * 100 : null,
    days: days.length,
    missed: 0,
  };
}

/** The four headline cards over the three models: the Model tag report, which already shows ties. */
export function modelHeadline(): (TagRowStats & { slug: ModelSlug })[] | null {
  const report = tagReport("model");
  if (!report?.headline) return null;
  const { best, least, mostActive, bestWinRate } = report.headline;
  return [best, least, mostActive, bestWinRate].map((row) => ({ ...row, slug: slugOfModelId(row.value)! }));
}
export const modelHeadlineTies = () => tagReport("model")?.headline?.ties ?? null;

/* -------------------------------------------------------------------- rules -------------------------------------------------------------------- */

/** One rubric star as a rule. Follow rate = the star's pass rate over the model's reviewed trades. */
export interface StarRule {
  readonly star: StarNumber;
  readonly numeral: string;
  readonly name: string;
  readonly criterion: string;
  readonly reviewed: number;
  readonly followed: number;
  /** null with no reviewed trade. */
  readonly followRatePct: number | null;
  /** Net, win rate and profit factor over the trades that followed the rule. */
  readonly ofFollowed: PeriodStats;
}

export interface AutoFailRule {
  readonly fail: AutomaticFail;
  readonly reviewed: number;
  readonly flagged: number;
  readonly ofFlagged: PeriodStats;
}

export function starRules(slug: ModelSlug): StarRule[] {
  const model = strategyBySlug(slug)!.modelId;
  const reviewed = rowsOf(slug).filter((r) => r.fixture.reviewed).map((r) => r.fixture);
  return RUBRIC_STARS.map(({ star, numeral, name }) => {
    const followed = reviewed.filter((t) => !t.failedStars.includes(star));
    return {
      star,
      numeral,
      name,
      criterion: RUBRIC_CRITERIA[model][star],
      reviewed: reviewed.length,
      followed: followed.length,
      followRatePct: reviewed.length ? (followed.length / reviewed.length) * 100 : null,
      ofFollowed: periodStats(followed),
    };
  });
}

export function autoFailRules(slug: ModelSlug): AutoFailRule[] {
  const model = strategyBySlug(slug)!.modelId;
  const reviewed = rowsOf(slug).filter((r) => r.fixture.reviewed).map((r) => r.fixture);
  return automaticFailsFor(model).map((fail) => {
    const flagged = reviewed.filter((t) => t.autoFail === fail.id);
    return { fail, reviewed: reviewed.length, flagged: flagged.length, ofFlagged: periodStats(flagged) };
  });
}

/* -------------------------------------------------------------------- facts -------------------------------------------------------------------- */

/** Overview facts, each from the trading docs through core. */
export function modelFacts(slug: ModelSlug) {
  const model = strategyBySlug(slug)!.modelId;
  return {
    minR: { value: RULES.minR.value[model], src: RULES.minR.src },
    maxRiskPct: { value: RULES.risk.maxRiskPct.value, src: RULES.risk.maxRiskPct.src },
    setups: taxonomyFor(slug).find((c) => c.id === "setups")?.tags ?? [],
  };
}

/** The categories and tags a model's trades carry (playbook §8): SLQ has no Trend, POI or Premium/Discount. */
export function taxonomyFor(slug: ModelSlug): { id: string; label: string; tags: readonly Tag[] }[] {
  const model = strategyBySlug(slug)!.modelId;
  return TAXONOMY.filter((c) => !c.models || c.models.includes(model)).map((c) => ({
    id: c.id,
    label: c.label,
    tags: c.id === "model" ? c.tags.filter((t) => t.value === model) : c.tags.filter((t) => (!t.model || t.model === model) && (!t.models || t.models.includes(model))),
  }));
}

/** Reviews graded on a version (every fixture review carries its version id). */
export const reviewsOn = (versionId: string) => TRADE_ROWS.filter((r) => r.fixture.versionId === versionId).length;
