/**
 * 3R-iii grading lab (fixtures only, no database): the grading queue and the state behind the
 * grade panel. Phase 4 builds the real one on the same core helpers.
 *
 * - The queue holds the trades still to grade: 19 Nov (unreviewed) and 12 Oct (No stop).
 *   "Practice on the month" adds the 11 reviewed November trades ungraded, to time the 30-second
 *   target. Nothing here touches the fixture grades.
 * - Every figure comes from core: `gradeScore`, `verdictOf`, `isAPlusGrade`, `missedRuleTags`,
 *   `saveProblems`, `checkTags`, `snapshotOf`, `riskCapPct`, `computeR`, `suggestModel`.
 * - A trade with no usable stop has no R and so no outcome: rules scoped to a result wait until the
 *   stop is typed (G4). Nothing is assumed for them.
 */
import {
  allMet,
  checkTags,
  tagsForTrade,
  computeR,
  cycleResult,
  gradeScore,
  isAPlusGrade,
  isBreakeven,
  isOverRiskCap,
  MODEL_TEMPLATES,
  missedRuleTags,
  riskCapPct,
  riskPctOf,
  saveProblems,
  snapshotOf,
  suggestModel,
  TAG_LIBRARY_TEMPLATE,
  verdictOf,
  type Emotion,
  type GradeScore,
  type GradeSnapshot,
  keyableRules,
  NO_OUTCOME,
  type ModelRule,
  type Outcome,
  type RResult,
  type RiskSettings,
  type RuleResult,
  type TagLibrary,
  type TradingModel,
  type Verdict,
} from "@chartemis/core";
import { create } from "zustand";
import { roundTo } from "@/lib/format";
import { TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { LAB_SETTINGS, labInstrument } from "./trading-settings";
import { TRADE_PAGES, type TradePageData } from "./trade-page-data";

/** The models the lab grades against: the three templates as they stand. */
export const GRADING_MODELS: readonly TradingModel[] = MODEL_TEMPLATES;
export const GRADING_LIBRARY: TagLibrary = TAG_LIBRARY_TEMPLATE;
const TAG_VALUE = new Map(GRADING_LIBRARY.flatMap((c) => c.tags.map((t) => [t.id, t.value] as const)));
export const tagValue = (id: string) => TAG_VALUE.get(id) ?? id;

const page = (slug: string) => TRADE_PAGES.find((t) => t.slug === slug)!;
/** Still to grade: the unreviewed trade and the No stop trade. */
export const DEFAULT_QUEUE: readonly string[] = ["19-nov", "12-oct"];
/** Practice: the reviewed November trades first (for timing), then 19 Nov, and 12 Oct, which needs a stop, last. */
export const PRACTICE_QUEUE: readonly string[] = [
  ...TRADE_PAGES.filter((t) => !t.outsideMonth && t.grades !== null && !DEFAULT_QUEUE.includes(t.slug)).map((t) => t.slug),
  ...DEFAULT_QUEUE,
];

export const tradeFor = (slug: string): TradePageData | undefined => TRADE_PAGES.find((t) => t.slug === slug);

/** What has been entered on one trade. */
export interface GradeDraft {
  readonly modelId: string | null;
  readonly discretionary: boolean;
  readonly results: Readonly<Record<string, RuleResult>>;
  readonly reasons: Readonly<Record<string, string>>;
  /** Tags picked by hand; the Mistakes tags of missed rules are added on top. */
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  /** The stop typed for a trade that has none (as text, so half-typed input never throws). */
  readonly stopText: string;
}

export interface SavedGrade {
  readonly snapshot: GradeSnapshot | null;
  readonly verdict: Verdict;
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  /** Seconds from opening the trade to saving it (lab timer). */
  readonly seconds: number | null;
  readonly gradedAt: string;
}

/** The graded history the model suggestion reads: the fixture reviews, then this session's saves. */
function history(saved: Readonly<Record<string, SavedGrade>>) {
  // Fixture reviews have no time of their own: their order in the month stands in for it.
  const ordered = TRADE_PAGES.filter((t) => t.grades !== null && !t.outsideMonth).map((t, i) => ({
    pair: t.pair,
    session: t.session,
    modelId: TEMPLATE_OF_FIXTURE[t.model],
    gradedAt: new Date(Date.UTC(2026, 10, 1) + i * 60_000).toISOString(),
  }));
  const mine = Object.entries(saved).map(([slug, s]) => ({ pair: page(slug).pair, session: page(slug).session, modelId: s.snapshot?.model.id ?? null, gradedAt: s.gradedAt }));
  return [...ordered, ...mine];
}

/**
 * Where the panel's starting model comes from: the model logged on the trade (before entry, as the
 * playbook asks) when there is one; else a suggestion from your last graded trade on the same pair
 * and session (an imported trade carries no model). The fixture trades all have a logged model.
 */
export function startingModel(slug: string, saved: Readonly<Record<string, SavedGrade>> = {}): { readonly id: string | null; readonly source: "logged" | "suggested" | "none" } {
  const t = page(slug);
  const logged = t.model ? TEMPLATE_OF_FIXTURE[t.model] : null;
  if (logged) return { id: logged, source: "logged" };
  const suggested = suggestModel(history(saved), { pair: t.pair, session: t.session });
  return { id: suggested, source: suggested ? "suggested" : "none" };
}

export function newDraft(slug: string, saved: Readonly<Record<string, SavedGrade>> = {}): GradeDraft {
  return {
    modelId: startingModel(slug, saved).id,
    discretionary: false,
    results: {},
    reasons: {},
    tagIds: [],
    emotion: null,
    stopText: "",
  };
}

const parsePrice = (s: string): number | null => {
  const v = Number(s.trim());
  return s.trim() && Number.isFinite(v) && v > 0 ? v : null;
};

/** R from the trade, or from the stop typed in the panel when it has none. */
export function rNow(t: TradePageData, stopText: string): RResult {
  if (t.rResult.kind === "ok") return t.rResult;
  const stop = parsePrice(stopText);
  if (stop === null) return t.rResult;
  return computeR({
    direction: t.direction === "Long" ? "long" : "short",
    entry: t.entry,
    stop,
    lots: t.lots,
    pipSize: labInstrument(t.pair).pipSize,
    pipValuePerLot: t.pipValuePerLot,
    grossPnl: t.gross,
    commission: t.commission,
    swap: t.swap,
  });
}

/**
 * A risk % for display (half away from zero, the one rounding rule). When the risk is over the cap
 * but would show as the cap itself (1.004% → "1.00%"), more decimals are shown so it visibly isn't.
 */
export function riskPctText(riskPct: number, capPct: number | null): string {
  for (const digits of [2, 3, 4]) {
    const shown = roundTo(riskPct, digits);
    if (capPct === null || !isOverRiskCap(riskPct, capPct) || shown > capPct) return `${shown.toFixed(digits)}%`;
  }
  return `${riskPct.toFixed(6)}%`;
}

/** How the panel names the source of the risk cap's Mistakes tag ("Added by …"). */
export const RISK_CAP_TAG_SOURCE = "Risk above your risk cap";

const outcomeFrom = (r: RResult): Outcome | null => (r.kind !== "ok" ? null : isBreakeven(r.r) ? "breakeven" : r.r > 0 ? "winner" : "loser");

/** Everything the panel shows for one trade, derived from its draft. */
export interface GradeView {
  readonly trade: TradePageData;
  readonly model: TradingModel | null;
  readonly r: RResult;
  readonly outcome: Outcome | null;
  /** The score so far, on the rules that can be graded now; null with no model. */
  readonly score: GradeScore | null;
  readonly verdict: Verdict;
  readonly aPlus: boolean;
  /** Mistakes tags the missed rules add, each with the rule that adds it. */
  readonly autoTags: readonly { readonly id: string; readonly rule: string }[];
  readonly tagIds: readonly string[];
  readonly problems: readonly string[];
  /** The risk cap for this trade (the discretion cap when discretionary), and the trade's risk %. */
  readonly capPct: number | null;
  readonly riskPct: number | null;
  readonly overCap: boolean;
  /** The cap applies but the risk % is unknown (no balance before the trade): can't be checked, so no A+. */
  readonly capUnchecked: boolean;
  /** The risk cap's linked Mistakes tag doesn't apply to this trade's model, so it wasn't added. */
  readonly capTagOutOfScope: boolean;
  readonly dataFlag: boolean;
}

/**
 * Where a risk above the cap comes from (Q120). `risk` is your Risk settings; `capMistakeTagId` is
 * the Mistakes tag you link to the risk cap, added to the trade when it is over. The London/NY FX
 * template links none (the trading docs name no such tag), so the lab adds none by default; the
 * setting and its column come with Phase 4.
 */
export interface RiskCapOptions {
  readonly risk?: RiskSettings;
  readonly capMistakeTagId?: string | null;
}

export function gradeView(slug: string, d: GradeDraft, opts: RiskCapOptions = {}): GradeView {
  const trade = page(slug);
  const risk = opts.risk ?? LAB_SETTINGS.risk;
  const capTagId = opts.capMistakeTagId ?? null;
  const model = GRADING_MODELS.find((m) => m.id === d.modelId) ?? null;
  const r = rNow(trade, d.stopText);
  const outcome = outcomeFrom(r);
  // Until the result is known, the score counts the rules that don't depend on it.
  const scoreOutcome: Outcome = outcome ?? "winner";
  const pendingIds = model && !outcome ? new Set(model.groups.flatMap((g) => g.rules).filter((x) => x.kind !== "info" && x.appliesTo !== "always").map((x) => x.id)) : new Set<string>();
  const scored = model && pendingIds.size ? { ...model, groups: model.groups.map((g) => ({ ...g, rules: g.rules.filter((x) => !pendingIds.has(x.id)) })) } : model;
  const score = scored ? gradeScore(scored, d.results, scoreOutcome) : null;
  // The drawdown cut isn't modelled in the lab (no balance history), so reducedRisk is off.
  const capPct = riskCapPct({ discretion: d.discretionary, reducedRisk: false }, risk);
  const riskPct = riskPctOf(r.kind === "ok" ? r.risk : null, trade.balanceBefore);
  // Q120: a risk above the cap never blocks Save; it is a rule break (discretionary keeps its verdict).
  const overCap = isOverRiskCap(riskPct, capPct);
  // A verdict needs the result: with no R it stays open, unless a hard rule is already missed
  // (a rule break whatever the result) or the trade is discretionary (a flag, not a result).
  // With no R there is no risk %, so the cap can't be over yet.
  // The cap applies but the trade's risk % is unknown (no balance before it): say so, and no A+.
  const capUnchecked = capPct !== null && r.kind === "ok" && riskPct === null;
  const verdict: Verdict = d.discretionary
    ? "discretionary"
    : !scored
      ? "open"
      : outcome
        ? verdictOf({ model: scored, results: d.results, outcome, discretionary: false, overRiskCap: overCap })
        : score?.hardMisses.length
          ? "rule-break"
          : "open";
  const ruleIds = model && outcome ? missedRuleTags(model, d.results, outcome) : scored ? missedRuleTags(scored, d.results, scoreOutcome) : [];
  const ruleOf = (tagId: string) => model?.groups.flatMap((g) => g.rules).find((x) => x.mistakeTagId === tagId && d.results[x.id] === "missed")?.text ?? "";
  // The linked tag is added only where the trade may carry it (its model's scope, or no_model), so
  // it can never block Save (Q120); out of scope, the panel says so instead.
  const capTagWanted = overCap && capTagId !== null && !ruleIds.includes(capTagId);
  const capTagInScope = capTagWanted && tagsForTrade(GRADING_LIBRARY, model?.id ?? null).some((c) => c.tags.some((t) => t.id === capTagId));
  const capTagOutOfScope = capTagWanted && !capTagInScope;
  const autoTags = [...ruleIds.map((id) => ({ id, rule: ruleOf(id) })), ...(capTagInScope ? [{ id: capTagId!, rule: RISK_CAP_TAG_SOURCE }] : [])];
  const tagIds = [...new Set([...d.tagIds, ...autoTags.map((a) => a.id)])];
  const dataFlag = r.kind !== "ok" || (trade.excursion?.issues.length ?? 0) > 0;
  const aPlus =
    !!model && !!outcome && !capUnchecked && isAPlusGrade({ model, results: d.results, outcome, discretionary: d.discretionary, unresolvedDataFlag: dataFlag, overRiskCap: overCap });
  const problems = [
    ...(!model && !d.discretionary ? ["Pick a model, or turn on Discretionary."] : []),
    // No R, no result to keep: never saved, with a model or without (CLAUDE.md non-negotiable 2).
    ...(model
      ? saveProblems({ model, results: d.results, reasons: d.reasons, outcome, tagProblems: checkTags(GRADING_LIBRARY, model.id, tagIds) })
      : [...(outcome === null ? [NO_OUTCOME] : []), ...(d.discretionary ? checkTags(GRADING_LIBRARY, null, tagIds) : [])]),
  ];
  return { trade, model, r, outcome, score, verdict, aPlus, autoTags, tagIds, problems, capPct, riskPct, overCap, capUnchecked, capTagOutOfScope, dataFlag };
}

/** The rules keys 1–9 change in a group: only those graded now, the same list the numbers show. */
export const keyedRules = (rules: readonly ModelRule[], outcome: Outcome | null, results: Readonly<Record<string, RuleResult>>) =>
  keyableRules(rules, outcome, results).slice(0, 9);

interface GradingState {
  readonly queue: readonly string[];
  readonly practice: boolean;
  readonly drafts: Readonly<Record<string, GradeDraft>>;
  readonly undo: Readonly<Record<string, readonly GradeDraft[]>>;
  readonly saved: Readonly<Record<string, SavedGrade>>;
  /** When each trade was first opened (ms), for the lab timer. */
  readonly opened: Readonly<Record<string, number>>;
  draft(slug: string): GradeDraft;
  open(slug: string, now: number): void;
  change(slug: string, recipe: (d: GradeDraft) => GradeDraft): void;
  cycle(slug: string, rule: ModelRule): void;
  markAllMet(slug: string): void;
  undoLast(slug: string): boolean;
  /** Saves when nothing stops it; returns the problems otherwise. */
  save(slug: string, now: number): readonly string[];
  startPractice(): void;
  /** The "All graded" capture: the queue graded as a sample, so the page shows what a finished session looks like. */
  gradeSample(now: number): void;
  readonly sample: boolean;
  reset(): void;
}

const INITIAL = { queue: DEFAULT_QUEUE, practice: false, sample: false, drafts: {}, undo: {}, saved: {}, opened: {} };

/** A sample grade for the "All graded" capture: the logged model, every rule met, the first tag of each needed category. */
function sampleDraft(slug: string): GradeDraft {
  const d = newDraft(slug);
  const model = GRADING_MODELS.find((m) => m.id === d.modelId)!;
  // 12 Oct has no stop: the sample uses the stop its review note gives (a legacy level, shown elsewhere with a flag).
  const stopText = slug === "12-oct" ? String(page(slug).noteLevels?.stop ?? "") : "";
  const outcome = gradeView(slug, { ...d, stopText }).outcome;
  const needed = tagsForTrade(GRADING_LIBRARY, model.id).filter((c) => c.required).map((c) => c.tags[0]!.id);
  return { ...d, stopText, results: allMet(model, {}, outcome), tagIds: needed };
}

export const createGrading = () =>
  create<GradingState>()((set, get) => ({
    ...INITIAL,
    draft(slug) {
      return get().drafts[slug] ?? newDraft(slug, get().saved);
    },
    open(slug, now) {
      if (get().opened[slug] === undefined) set((s) => ({ opened: { ...s.opened, [slug]: now } }));
    },
    change(slug, recipe) {
      const before = get().draft(slug);
      const after = recipe(before);
      if (after === before) return;
      set((s) => ({ drafts: { ...s.drafts, [slug]: after }, undo: { ...s.undo, [slug]: [...(s.undo[slug] ?? []), before].slice(-50) } }));
    },
    cycle(slug, rule) {
      get().change(slug, (d) => {
        const next = cycleResult(rule, d.results[rule.id]);
        return next === null ? d : { ...d, results: { ...d.results, [rule.id]: next } };
      });
    },
    markAllMet(slug) {
      get().change(slug, (d) => {
        const model = GRADING_MODELS.find((m) => m.id === d.modelId);
        if (!model) return d;
        const results = allMet(model, d.results, gradeView(slug, d).outcome);
        return Object.keys(results).length === Object.keys(d.results).length ? d : { ...d, results };
      });
    },
    undoLast(slug) {
      const stack = get().undo[slug] ?? [];
      const prev = stack.at(-1);
      if (!prev) return false;
      set((s) => ({ drafts: { ...s.drafts, [slug]: prev }, undo: { ...s.undo, [slug]: stack.slice(0, -1) } }));
      return true;
    },
    save(slug, now) {
      const d = get().draft(slug);
      const v = gradeView(slug, d);
      if (v.problems.length) return v.problems;
      const gradedAt = new Date(now).toISOString();
      const snapshot = v.model
        ? snapshotOf({ model: v.model, results: d.results, reasons: d.reasons, outcome: v.outcome!, discretionary: d.discretionary, gradedAt, riskCapPct: v.capPct, riskPct: v.riskPct, r: v.r.kind === "ok" ? v.r.r : null, tagValue })
        : null;
      const opened = get().opened[slug];
      set((s) => ({
        saved: { ...s.saved, [slug]: { snapshot, verdict: v.verdict, tagIds: v.tagIds, emotion: d.emotion, seconds: opened === undefined ? null : Math.round((now - opened) / 1000), gradedAt } },
      }));
      return [];
    },
    gradeSample(now) {
      if (Object.keys(get().saved).length) return;
      for (const slug of get().queue) {
        get().change(slug, () => sampleDraft(slug));
        get().save(slug, now);
      }
      set({ sample: true });
    },
    startPractice() {
      set({ ...INITIAL, queue: PRACTICE_QUEUE, practice: true });
    },
    reset() {
      set(INITIAL);
    },
  }));

/** One store per browser session, shared by the queue and panel routes. */
export const useGrading = createGrading();

/** The next trade still to grade after this one, or null when the queue is done. */
export function nextInQueue(queue: readonly string[], saved: Readonly<Record<string, unknown>>, after?: string): string | null {
  const start = after ? queue.indexOf(after) + 1 : 0;
  return [...queue.slice(start), ...queue.slice(0, start)].find((s) => !(s in saved) && s !== after) ?? null;
}

/** Lab presets for the state routes, applied once on a fresh trade (capture and review only). */
export type GradePreset = "rule-break" | "discretionary";
export function applyPreset(slug: string, d: GradeDraft, preset: GradePreset): GradeDraft {
  const model = GRADING_MODELS.find((m) => m.id === d.modelId);
  if (!model) return d;
  const v = gradeView(slug, d);
  const results = { ...allMet(model, d.results, v.outcome) };
  const hard = model.groups.flatMap((g) => g.rules).find((x) => x.kind === "hard" && results[x.id] === "met");
  if (preset === "rule-break" && hard) return { ...d, results: { ...results, [hard.id]: "missed" }, reasons: { ...d.reasons, [hard.id]: "Sample reason, as typed in the panel." } };
  return { ...d, results, discretionary: true };
}
