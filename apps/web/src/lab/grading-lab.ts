/**
 * 3R-iii grading lab (fixtures only, no database): the fixture month as a grading source for the
 * shared engine (`lib/grading/engine.ts`, which the real `/grade` uses too). Nothing here touches
 * the fixture grades.
 *
 * - The queue holds the trades still to grade: 19 Nov (unreviewed) and 12 Oct (No stop).
 *   "Practice on the month" adds the 11 reviewed November trades ungraded, to time the 30-second
 *   target.
 * - The functions keep their lab signatures (a fixture slug, the lab's source), so the lab routes
 *   and tests read as before.
 */
import { MODEL_TEMPLATES, TAG_LIBRARY_TEMPLATE, type RiskSettings, type TagLibrary, type TradingModel } from "@chartemis/core";
import * as engine from "@/lib/grading/engine";
import type { GradeDraft, GradePreset, GradeTrade, GradeView, GradingSource, SavedGrade } from "@/lib/grading/engine";
import { TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { withSampleAuto } from "./sample-auto";
import { LAB_SETTINGS, labInstrument } from "./trading-settings";
import { TRADE_PAGES, type TradePageData } from "./trade-page-data";

export type { GradeDraft, GradePreset, GradeView, SavedGrade } from "@/lib/grading/engine";
export { keyedRules, nextInQueue, riskPctText, RISK_CAP_TAG_SOURCE } from "@/lib/grading/engine";

/** The models the lab grades against: the three templates as they stand. */
/** The template models, with the lab's sample auto-checks (V1.1 P1-10), as the Models lab shows them. */
export const GRADING_MODELS: readonly TradingModel[] = MODEL_TEMPLATES.map((t) => withSampleAuto(t, t.key));
export const GRADING_LIBRARY: TagLibrary = TAG_LIBRARY_TEMPLATE;
export const tagValue = engine.tagValueIn(GRADING_LIBRARY);

/** Still to grade: the unreviewed trade and the No stop trade. */
export const DEFAULT_QUEUE: readonly string[] = ["19-nov", "12-oct"];
/** Practice: the reviewed November trades first (for timing), then 19 Nov, and 12 Oct, which needs a stop, last. */
export const PRACTICE_QUEUE: readonly string[] = [
  ...TRADE_PAGES.filter((t) => !t.outsideMonth && t.grades !== null && !DEFAULT_QUEUE.includes(t.slug)).map((t) => t.slug),
  ...DEFAULT_QUEUE,
];

export const tradeFor = (slug: string): TradePageData | undefined => TRADE_PAGES.find((t) => t.slug === slug);

/** A fixture trade as the panel grades it. */
export function labGradeTrade(t: TradePageData): GradeTrade {
  return {
    slug: t.slug,
    chipLabel: t.day,
    pair: t.pair,
    direction: t.direction,
    dateLabel: t.dateLabel,
    openTime: t.openTime,
    closeTime: t.closeTime,
    session: t.session,
    window: t.window,
    entry: t.entry,
    stopField: t.stopField,
    targetField: t.targetField,
    net: t.net,
    gross: t.gross,
    commission: t.commission,
    swap: t.swap,
    lots: t.lots,
    pipSize: labInstrument(t.pair).pipSize,
    pipValuePerLot: t.pipValuePerLot,
    rResult: t.rResult,
    balanceBefore: t.balanceBefore,
    excursionIssues: t.excursion?.issues ?? [],
    loggedModelId: t.model ? (TEMPLATE_OF_FIXTURE[t.model] ?? null) : null,
    moneySymbol: "$",
    rev: 0,
    // 12 Oct has no stop: the sample uses the stop its review note gives (a legacy level, flagged elsewhere).
    sampleStop: t.noteLevels?.stop ?? null,
    breakevenR: 0.1,
    // The lab has no balance history to cut risk with; the fixture month stays at 1% (tested).
    reducedRisk: false,
    loggedDiscretionary: false,
    previous: null,
  };
}

/** The graded history the model suggestion reads: the fixture reviews, in month order. */
const HISTORY = TRADE_PAGES.filter((t) => t.grades !== null && !t.outsideMonth).map((t, i) => ({
  pair: t.pair,
  session: t.session,
  modelId: TEMPLATE_OF_FIXTURE[t.model] ?? null,
  // Fixture reviews have no time of their own: their order in the month stands in for it.
  gradedAt: new Date(Date.UTC(2026, 10, 1) + i * 60_000).toISOString(),
}));

/** The lab's grading source. The risk-cap tag is none: the London/NY FX template links none (Q120). */
export const LAB_SOURCE: GradingSource = {
  trades: Object.fromEntries(TRADE_PAGES.map((t) => [t.slug, labGradeTrade(t)])),
  models: GRADING_MODELS,
  library: GRADING_LIBRARY,
  risk: LAB_SETTINGS.risk,
  capMistakeTagId: null,
  history: HISTORY,
  queue: DEFAULT_QUEUE,
  practiceQueue: PRACTICE_QUEUE,
  basePath: "/lab/grade",
  screenshots: true,
};

/**
 * Labelled lab-only sample model variant (#174): adds one winner-scoped, one loser-scoped, and one
 * breakeven-scoped rule to SLQ's Management section so Phase 1 deferral → Reveal → Phase 2 unlock
 * can be verified across all three `AppliesTo` outcomes without touching canonical templates.
 */
export const SCOPED_SAMPLE_RULE_IDS = {
  winner: "slq.sample-scoped-winner",
  loser: "slq.sample-scoped-loser",
  breakeven: "slq.sample-scoped-breakeven",
} as const;

export const SCOPED_SAMPLE_MODELS: readonly TradingModel[] = GRADING_MODELS.map((m) => {
  if (m.id !== "slq") return m;
  return {
    ...m,
    groups: m.groups.map((g) => {
      if (g.title !== "Management") return g;
      return {
        ...g,
        rules: [
          ...g.rules,
          {
            id: SCOPED_SAMPLE_RULE_IDS.winner,
            text: "Sample: held winner to planned target without early exit.",
            kind: "check" as const,
            appliesTo: "winner" as const,
            mistakeTagId: "mistakes.pre-target-exit",
            autoCheck: null,
            archived: false,
          },
          {
            id: SCOPED_SAMPLE_RULE_IDS.loser,
            text: "Sample: honoured initial stop on loss without widening.",
            kind: "check" as const,
            appliesTo: "loser" as const,
            mistakeTagId: "mistakes.entry-can-be-refined",
            autoCheck: null,
            archived: false,
          },
          {
            id: SCOPED_SAMPLE_RULE_IDS.breakeven,
            text: "Sample: moved to breakeven only after model condition.",
            kind: "check" as const,
            appliesTo: "breakeven" as const,
            mistakeTagId: "mistakes.premature-breakeven",
            autoCheck: null,
            archived: false,
          },
        ],
      };
    }),
  };
});

/** Lab-only source using `SCOPED_SAMPLE_MODELS` for `/lab/grade/[day]/hidden-scoped` previews and tests. */
export const SCOPED_LAB_SOURCE: GradingSource = {
  ...LAB_SOURCE,
  models: SCOPED_SAMPLE_MODELS,
  queue: ["19-nov", "9-nov", "11-nov", "12-oct"],
};

/**
 * Where a risk above the cap comes from (Q120). `risk` is your Risk settings; `capMistakeTagId` is
 * the Mistakes tag you link to the risk cap, added to the trade when it is over.
 */
export interface RiskCapOptions {
  readonly risk?: RiskSettings;
  readonly capMistakeTagId?: string | null;
}

const withOptions = (opts: RiskCapOptions): GradingSource =>
  opts.risk === undefined && opts.capMistakeTagId === undefined ? LAB_SOURCE : { ...LAB_SOURCE, risk: opts.risk ?? LAB_SOURCE.risk, capMistakeTagId: opts.capMistakeTagId ?? null };

export const startingModel = (slug: string, saved: Readonly<Record<string, SavedGrade>> = {}) => engine.startingModel(LAB_SOURCE, slug, saved);
export const newDraft = (slug: string, saved: Readonly<Record<string, SavedGrade>> = {}) => engine.newDraft(LAB_SOURCE, slug, saved);
export const rNow = (t: TradePageData, stopText: string) => engine.rNow(labGradeTrade(t), stopText);
export const gradeView = (slug: string, d: GradeDraft, opts: RiskCapOptions = {}): GradeView => engine.gradeView(withOptions(opts), slug, d);
export const applyPreset = (slug: string, d: GradeDraft, preset: GradePreset) => engine.applyPreset(LAB_SOURCE, slug, d, preset);
export const createGrading = () => engine.createGrading(LAB_SOURCE);

/** One store per browser session, shared by the queue and panel routes. */
export const useGrading = createGrading();
