/**
 * Fixture-month figures per template model (lab only). The three template models' trades in the
 * fixture month give the Models lab its sample figures and headline cards; the trade pages keep the
 * version each fixture review was graded on (pinned, non-negotiable 3).
 */

import { MODEL_VERSION_ID, type FixtureModel } from "./fixtures";
import { LAB_USER_ID } from "./notebook-data";
import { dayResult, reportStats, tagReport, type ReportStats, type TagRowStats } from "./reports-data";
import { MODEL_ID } from "./trade-page-data";
import { TRADE_ROWS, type TradeRow } from "./trades-data";

export type ModelSlug = "slq" | "traditional-smc" | "smc-2-0";
export const MODEL_SLUGS: readonly ModelSlug[] = ["slq", "traditional-smc", "smc-2-0"];

/** A `strategies` row. One per model. */
export interface StrategyRow {
  readonly id: ModelSlug;
  readonly userId: string;
  readonly name: FixtureModel;
  /** The fixture Model tag value ("slq", "smc", "smc 2.0"). */
  readonly modelId: string;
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
