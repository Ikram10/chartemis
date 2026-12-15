/**
 * The grading panel's state and view (3R-iii, live in 4C), on any source of trades: the lab's
 * fixtures (`lab/grading-lab.ts`) or the user's own trades (`/grade`). Every figure comes from core:
 * `gradeScore`, `verdictOf`, `isAPlusGrade`, `missedRuleTags`, `saveProblems`, `checkTags`,
 * `snapshotOf`, `riskCapPct`, `computeR`, `suggestModel`.
 *
 * A trade with no usable stop has no R and so no outcome: rules scoped to a result wait until the
 * stop is typed (G4). Nothing is assumed for them.
 */
import {
  allMet,
  checkTags,
  computeR,
  cycleResult,
  gradeScore,
  isAPlusGrade,
  letterGrade,
  type LetterGrade,
  isBreakeven,
  isOverRiskCap,
  keyableRules,
  missedRuleTags,
  NO_OUTCOME,
  riskCapPct,
  riskPctOf,
  saveProblems,
  snapshotOf,
  suggestModel,
  tagsForTrade,
  verdictOf,
  type Emotion,
  type ExcursionIssue,
  type GradeScore,
  type GradeSnapshot,
  type ModelRule,
  type Outcome,
  type RResult,
  type RiskSettings,
  type RuleResult,
  type TagLibrary,
  type TradingModel,
  type Verdict,
} from "@chartemis/core";
import type { ReactNode } from "react";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { roundTo } from "@/lib/format";
import { parseDraft, reconcile, sameDraft, type DraftConflict, type ServerDraft } from "./server-drafts";

/** One trade as the panel grades it. */
export interface GradeTrade {
  /** The route key: a fixture slug in the lab, the trade id in the app. */
  readonly slug: string;
  /** The queue chip: "19 Nov" in the lab, "19 Nov · EURUSD" in the app. */
  readonly chipLabel: string;
  readonly pair: string;
  readonly direction: "Long" | "Short";
  readonly dateLabel: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly session: string | null;
  readonly window: string | null;
  readonly entry: number;
  readonly stopField: number | null;
  readonly targetField: number | null;
  readonly net: number;
  readonly gross: number;
  readonly commission: number;
  readonly swap: number;
  readonly lots: number;
  readonly pipSize: number;
  /** Display decimals for prices; defaults to `priceDigitsOf(pipSize)` when omitted. */
  readonly priceDigits?: number;
  /** Money per pip per lot at entry; null when unknown (another currency, Q115): no stop can be typed then. */
  readonly pipValuePerLot: number | null;
  readonly rResult: RResult;
  readonly balanceBefore: number | null;
  readonly excursionIssues: readonly ExcursionIssue[];
  /** The model logged on the trade (typed with it); null for an import (Q133: grading sets it). */
  readonly loggedModelId: string | null;
  /** A backtest session's trade (guardrail 6): graded only on the session's model. */
  readonly lockedModelId?: string | null;
  /** The account's currency symbol. */
  readonly moneySymbol: string;
  /** The trade's rev, for the save (the app); 0 in the lab. */
  readonly rev: number;
  /** The account's breakeven band, ±R: decides win, loss or breakeven, as the trade's stored result. */
  readonly breakevenR: number;
  /** The drawdown rule had cut risk when the trade opened (Q87: realised equity): the reduced cap applies. */
  readonly reducedRisk: boolean;
  /** Logged as Discretionary (Q101): the grade starts so. */
  readonly loggedDiscretionary: boolean;
  /** The grade already saved, for a re-grade (Q136): the panel starts from it and says saving replaces it. */
  readonly previous: PreviousGrade | null;
  /** Lab only: the stop the "All graded" sample types for a trade with none. */
  readonly sampleStop?: number | null;
}

export interface PreviousGrade {
  readonly modelId: string | null;
  readonly discretionary: boolean;
  readonly results: Readonly<Record<string, RuleResult>>;
  readonly reasons: Readonly<Record<string, string>>;
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  /** The trader's own 1–5 execution rating as saved (0036), or none. */
  readonly executionStars: number | null;
  /** "27 Nov 2026" */
  readonly gradedOn: string;
  /** The trade's R, net, lots or close changed since (new closes joined, Q134, or an edit). */
  readonly changedSince: boolean;
}

export interface PersistInput {
  readonly trade: GradeTrade;
  readonly view: GradeView;
  readonly draft: GradeDraft;
  readonly snapshot: GradeSnapshot | null;
  readonly seconds: number | null;
  /** The trade's rev now (raised by earlier saves this session). */
  readonly rev: number;
}

/** A save's answer: the trade's new rev on success; on a conflict the page offers Reload. */
export type PersistResult = { readonly ok: true; readonly rev?: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

/** Where the panel's trades, models, tags and settings come from, and where a grade goes. */
export interface GradingSource {
  readonly trades: Readonly<Record<string, GradeTrade>>;
  readonly models: readonly TradingModel[];
  readonly library: TagLibrary;
  readonly risk: RiskSettings;
  /** The Mistakes tag a risk above the cap adds (Q120), or none. */
  readonly capMistakeTagId: string | null;
  /** Graded trades the model suggestion reads (newest last). */
  readonly history: readonly { readonly pair: string; readonly session: string | null; readonly modelId: string | null; readonly gradedAt: string }[];
  readonly queue: readonly string[];
  /** Every trade waiting, when the queue shows only the first of them (the app). */
  readonly queueTotal?: number;
  readonly practiceQueue?: readonly string[];
  /** "/lab/grade" or "/grade". */
  readonly basePath: string;
  /** Where Save goes back to (a backtest session's workbench), in place of the next trade in the queue. */
  readonly returnPath?: string;
  /** The lab's pasted screenshot, kept in the tab. */
  readonly screenshots: boolean;
  /** The trade's saved screenshots (the app, 4E-ii): a pasted one uploads at once, apart from Save (Q137). */
  readonly attachments?: (tradeId: string, opts?: { readonly veiled?: boolean }) => ReactNode;
  /** Saves a grade to the server (the app); the lab keeps it in the tab. */
  readonly persist?: (slug: string, input: PersistInput) => Promise<PersistResult>;
}

/** What has been entered on one trade. */
export interface GradeDraft {
  readonly modelId: string | null;
  readonly discretionary: boolean;
  readonly results: Readonly<Record<string, RuleResult>>;
  readonly reasons: Readonly<Record<string, string>>;
  /** Tags picked by hand; the Mistakes tags of missed rules are added on top. */
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  /** Your own 1–5 rating of the execution (12 Dec 2026, 0036): optional, never part of the verdict.
   *  Optional on the type so a draft kept in the browser before it existed still reads. */
  readonly executionStars?: number | null;
  /** The stop typed for a trade that has none (as text, so half-typed input never throws). */
  readonly stopText: string;
}

export interface SavedGrade {
  readonly snapshot: GradeSnapshot | null;
  readonly verdict: Verdict;
  /** A+ as the panel decided it (shown on "All graded", audit P2-2); absent on grades kept before it. */
  readonly aPlus?: boolean;
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  /** Your 1–5 execution rating, saved with the grade (0036). */
  readonly executionStars?: number | null;
  /** Seconds from opening the trade to saving it. */
  readonly seconds: number | null;
  readonly gradedAt: string;
}

const tradeOf = (src: GradingSource, slug: string): GradeTrade => {
  const t = src.trades[slug];
  if (!t) throw new Error(`No trade "${slug}" to grade`);
  return t;
};

export const tagValueIn = (library: TagLibrary) => {
  const map = new Map(library.flatMap((c) => c.tags.map((t) => [t.id, t.value] as const)));
  return (id: string) => map.get(id) ?? id;
};

/**
 * Where the panel's starting model comes from: the model logged on the trade when there is one;
 * else a suggestion from your last graded trade on the same pair and session (an import has none).
 */
export function startingModel(src: GradingSource, slug: string, saved: Readonly<Record<string, SavedGrade>> = {}): { readonly id: string | null; readonly source: "logged" | "suggested" | "none" } {
  const t = tradeOf(src, slug);
  if (t.lockedModelId) return { id: t.lockedModelId, source: "logged" };
  if (t.loggedModelId && src.models.some((m) => m.id === t.loggedModelId)) return { id: t.loggedModelId, source: "logged" };
  const mine = Object.entries(saved).flatMap(([s, g]) => (src.trades[s] ? [{ pair: src.trades[s]!.pair, session: src.trades[s]!.session, modelId: g.snapshot?.model.id ?? null, gradedAt: g.gradedAt }] : []));
  const suggested = suggestModel([...src.history, ...mine], { pair: t.pair, session: t.session });
  return { id: suggested && src.models.some((m) => m.id === suggested) ? suggested : null, source: suggested ? "suggested" : "none" };
}

export function newDraft(src: GradingSource, slug: string, saved: Readonly<Record<string, SavedGrade>> = {}, opts?: { readonly hidden?: boolean }): GradeDraft {
  const t = tradeOf(src, slug);
  // A re-grade starts from the grade saved (Q136); a first grade from what was logged on the trade.
  const p = t.previous;
  if (p && (p.modelId === null || src.models.some((m) => m.id === p.modelId)) && (!t.lockedModelId || p.modelId === t.lockedModelId))
    return { modelId: p.modelId, discretionary: p.discretionary, results: p.results, reasons: p.reasons, tagIds: p.tagIds, emotion: p.emotion, executionStars: p.executionStars, stopText: "" };
  const start: GradeDraft = { modelId: startingModel(src, slug, saved).id, discretionary: t.loggedDiscretionary, results: {}, reasons: {}, tagIds: [], emotion: null, executionStars: null, stopText: "" };
  return { ...start, results: autoResults(src, slug, start, opts) };
}

/**
 * Met or Missed for the model's auto-checked rules (V1.1 P1-10, 0028), from facts the trade already
 * holds: a usable stop, risk within the cap, opened inside an execution window. Only rules that apply
 * to the trade's result are filled, and a fact that isn't known (risk with no balance) is left to
 * you. Used for a first grade and when the model changes; you can change any of them.
 * When `opts.hidden` is true, outcome-scoped rules (`appliesTo !== "always"`) are skipped until reveal.
 */
export function autoResults(src: GradingSource, slug: string, d: GradeDraft, opts?: { readonly hidden?: boolean }): Record<string, RuleResult> {
  const model = src.models.find((m) => m.id === d.modelId);
  if (!model) return { ...d.results };
  const v = gradeView(src, slug, { ...d, results: {} });
  const out: Record<string, RuleResult> = { ...d.results };
  for (const rule of model.groups.filter((g) => !g.archived).flatMap((g) => g.rules)) {
    if (!rule.autoCheck || rule.archived || rule.kind === "info" || rule.id in out) continue;
    if (opts?.hidden && rule.appliesTo !== "always") continue;
    if (rule.appliesTo !== "always" && rule.appliesTo !== v.outcome) continue;
    const met =
      rule.autoCheck === "stop"
        ? v.r.kind === "ok"
        : rule.autoCheck === "window"
          ? v.trade.window !== null
          : v.capPct === null || v.riskPct === null
            ? null
            : !v.overCap;
    if (met !== null) out[rule.id] = met ? "met" : "missed";
  }
  return out;
}

/**
 * A draft after a change to a fact the auto-checks read (the Discretionary flag, a typed stop, or reveal): each
 * auto-checked rule still showing what the checks gave before the change (or nothing) takes what they
 * give now, so a stale Met or Missed is never saved; a result you set yourself stays.
 */
export function withFreshAuto(
  src: GradingSource,
  slug: string,
  before: GradeDraft,
  after: GradeDraft,
  opts?: { readonly hidden?: boolean; readonly beforeHidden?: boolean; readonly afterHidden?: boolean },
): GradeDraft {
  const wasHidden = opts?.beforeHidden ?? opts?.hidden ?? false;
  const nowHidden = opts?.afterHidden ?? opts?.hidden ?? false;
  const was = autoResults(src, slug, { ...before, results: {} }, { hidden: wasHidden });
  const now = autoResults(src, slug, { ...after, results: {} }, { hidden: nowHidden });
  const results: Record<string, RuleResult> = { ...after.results };
  for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) {
    const current = results[id];
    if (current !== undefined && current !== was[id]) continue;
    if (now[id] === undefined) delete results[id];
    else results[id] = now[id]!;
  }
  return { ...after, results };
}

export const parsePrice = (s: string): number | null => {
  const v = Number(s.trim());
  return s.trim() && Number.isFinite(v) && v > 0 ? v : null;
};

/**
 * The queue's "Stop needed" mark: the trade has no usable stop and its draft gives none yet. A valid
 * stop typed in the panel clears it before Save (audit, Ikram 7 Dec 2026).
 */
export function stopNeeded(t: GradeTrade, draft: Pick<GradeDraft, "stopText"> | undefined): boolean {
  if (t.rResult.kind === "ok") return false;
  return !draft || rNow(t, draft.stopText).kind !== "ok";
}

/** R from the trade, or from the stop typed in the panel when it has none. */
export function rNow(t: GradeTrade, stopText: string): RResult {
  if (t.rResult.kind === "ok") return t.rResult;
  const stop = parsePrice(stopText);
  if (stop === null || t.pipValuePerLot === null) return t.rResult;
  return computeR({
    direction: t.direction === "Long" ? "long" : "short",
    entry: t.entry,
    stop,
    lots: t.lots,
    pipSize: t.pipSize,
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

/** Win, loss or breakeven on the account's own band, as the trade's stored result. */
const outcomeFrom = (r: RResult, breakevenR: number): Outcome | null => (r.kind !== "ok" ? null : isBreakeven(r.r, breakevenR) ? "breakeven" : r.r > 0 ? "winner" : "loser");

/** Everything the panel shows for one trade, derived from its draft. */
export interface GradeView {
  readonly trade: GradeTrade;
  readonly model: TradingModel | null;
  readonly r: RResult;
  readonly outcome: Outcome | null;
  /** The score so far, on the rules that can be graded now; null with no model. */
  readonly score: GradeScore | null;
  readonly verdict: Verdict;
  readonly aPlus: boolean;
  /** The letter it would save with (A+, A, B, ✕; Ikram 10 Dec 2026); null until fully graded. */
  readonly letter: LetterGrade | null;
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

export function gradeView(src: GradingSource, slug: string, d: GradeDraft): GradeView {
  const trade = tradeOf(src, slug);
  const capTagId = src.capMistakeTagId;
  const model = src.models.find((m) => m.id === d.modelId) ?? null;
  const r = rNow(trade, d.stopText);
  const outcome = outcomeFrom(r, trade.breakevenR);
  // Until the result is known, the score counts the rules that don't depend on it.
  const scoreOutcome: Outcome = outcome ?? "winner";
  const pendingIds = model && !outcome ? new Set(model.groups.flatMap((g) => g.rules).filter((x) => x.kind !== "info" && x.appliesTo !== "always").map((x) => x.id)) : new Set<string>();
  const scored = model && pendingIds.size ? { ...model, groups: model.groups.map((g) => ({ ...g, rules: g.rules.filter((x) => !pendingIds.has(x.id)) })) } : model;
  const score = scored ? gradeScore(scored, d.results, scoreOutcome) : null;
  // The drawdown cut on realised equity when the trade opened (Q87), worked out with the trade.
  const capPct = riskCapPct({ discretion: d.discretionary, reducedRisk: trade.reducedRisk }, src.risk);
  const riskPct = riskPctOf(r.kind === "ok" ? r.risk : null, trade.balanceBefore);
  // Q120: a risk above the cap never blocks Save; it is a rule break (discretionary keeps its verdict).
  const overCap = isOverRiskCap(riskPct, capPct);
  // With no R the verdict waits, unless a hard rule is already missed or the trade is discretionary.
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
  // A missed rule's Mistakes tag is added unless it (or its category) is archived, as 0021 skips it.
  const live = new Set(src.library.filter((c) => !c.archived).flatMap((c) => c.tags.filter((x) => !x.archived).map((x) => x.id)));
  const ruleIds = (model && outcome ? missedRuleTags(model, d.results, outcome) : scored ? missedRuleTags(scored, d.results, scoreOutcome) : []).filter((id) => live.has(id));
  const ruleOf = (mistakeTag: string) => model?.groups.flatMap((g) => g.rules).find((x) => x.mistakeTagId === mistakeTag && d.results[x.id] === "missed")?.text ?? "";
  // The linked tag is added only where the trade may carry it, so it can never block Save (Q120).
  const capTagWanted = overCap && capTagId !== null && !ruleIds.includes(capTagId);
  const capTagInScope = capTagWanted && tagsForTrade(src.library, model?.id ?? null).some((c) => c.tags.some((t) => t.id === capTagId));
  const capTagOutOfScope = capTagWanted && !capTagInScope;
  const autoTags = [...ruleIds.map((id) => ({ id, rule: ruleOf(id) })), ...(capTagInScope ? [{ id: capTagId!, rule: RISK_CAP_TAG_SOURCE }] : [])];
  const tagIds = [...new Set([...d.tagIds, ...autoTags.map((a) => a.id)])];
  const dataFlag = r.kind !== "ok" || trade.excursionIssues.length > 0;
  const aPlus =
    // Q141: A+ needs the risk checked against a cap (one in force, and the risk % known).
    !!model && !!outcome && isAPlusGrade({ model, results: d.results, outcome, discretionary: d.discretionary, unresolvedDataFlag: dataFlag, overRiskCap: overCap, riskChecked: capPct !== null && riskPct !== null });
  // Model a discretionary trade's letter on its own rules; a rule break is ✕ from its first hard miss.
  const letter: LetterGrade | null =
    verdict === "rule-break"
      ? "X"
      : verdict === "open" || !score || !outcome || !score.complete || score.total === 0
        ? null
        : letterGrade({ verdict, aPlus, passed: score.passed, total: score.total, passMark: scored?.passMark ?? null, hardMiss: score.hardMisses.length > 0, overRiskCap: overCap });
  const problems = [
    ...(!model && !d.discretionary ? ["Pick a model, or turn on Discretionary."] : []),
    // No R, no result to keep: never saved, with a model or without (CLAUDE.md non-negotiable 2).
    ...(model
      ? saveProblems({ model, results: d.results, reasons: d.reasons, outcome, tagProblems: checkTags(src.library, model.id, tagIds) })
      : [...(outcome === null ? [NO_OUTCOME] : []), ...(d.discretionary ? checkTags(src.library, null, tagIds) : [])]),
  ];
  return { trade, model, r, outcome, score, verdict, aPlus, letter, autoTags, tagIds, problems, capPct, riskPct, overCap, capUnchecked, capTagOutOfScope, dataFlag };
}

/** The rules keys 1–9 change in a group: only those graded now, the same list the numbers show. */
export const keyedRules = (rules: readonly ModelRule[], outcome: Outcome | null, results: Readonly<Record<string, RuleResult>>) =>
  keyableRules(rules, outcome, results).slice(0, 9);

/** A grade ready to keep: what the store records, and what the app sends to the server. */
export interface Prepared {
  readonly problems: readonly string[];
  readonly view: GradeView;
  readonly draft: GradeDraft;
  readonly grade: SavedGrade | null;
}

export interface LastSavedBanner {
  readonly slug: string;
  readonly dateLabel: string;
  readonly rText: string | null;
  readonly verdictText: string;
}

export interface GradingState {
  readonly queue: readonly string[];
  readonly practice: boolean;
  readonly drafts: Readonly<Record<string, GradeDraft>>;
  readonly undo: Readonly<Record<string, readonly GradeDraft[]>>;
  readonly saved: Readonly<Record<string, SavedGrade>>;
  /** Opt-in results-hidden grading mode (#174, H1–H4). */
  readonly hideResults: boolean;
  /** Ephemeral per-trade reveal map while `hideResults` is ON; resets on reload and on Save. */
  readonly revealed: Readonly<Record<string, boolean>>;
  /** Quiet non-blocking summary of the just-saved trade shown on the next trade after a direct hidden save (H2 = A). */
  readonly lastSavedBanner: LastSavedBanner | null;
  /** When each trade was first opened (ms), for the timer. */
  readonly opened: Readonly<Record<string, number>>;
  /** Each trade's rev after a save this session (the source keeps the rev it was read with). */
  readonly revs: Readonly<Record<string, number>>;
  readonly sample: boolean;
  /** The server rev each draft was last synced at (0038; 0 = not on the server yet). Kept in this browser. */
  readonly draftRevs: Readonly<Record<string, number>>;
  /** Drafts another device changed since this one synced: the panel asks which to keep. */
  readonly conflicts: Readonly<Record<string, DraftConflict>>;
  draft(slug: string): GradeDraft;
  setHideResults(on: boolean): void;
  reveal(slug: string): void;
  hideAgain(slug: string): void;
  setLastSavedBanner(banner: LastSavedBanner | null): void;
  /** Brings this browser's drafts in step with the server's, once on opening (Q137). */
  syncFromServer(server: Readonly<Record<string, ServerDraft>>): void;
  setDraftRev(slug: string, rev: number): void;
  setConflict(slug: string, conflict: DraftConflict): void;
  /** Takes the other device's draft (none when it was finished or discarded there). */
  useTheirs(slug: string): void;
  /** Keeps this one: the next sync writes it over the other device's. */
  keepMine(slug: string): void;
  open(slug: string, now: number): void;
  change(slug: string, recipe: (d: GradeDraft) => GradeDraft): void;
  cycle(slug: string, rule: ModelRule): void;
  /** Every rule still blank marked met: the whole model (`A`), or one section (V1.1 P0-6). */
  markAllMet(slug: string, groupId?: string): void;
  undoLast(slug: string): boolean;
  /** Works out the grade without keeping it; its problems when it can't be saved. */
  prepare(slug: string, now: number): Prepared;
  /** Keeps a prepared grade (after the server took it, in the app), with the trade's new rev. */
  commit(slug: string, grade: SavedGrade, rev?: number): void;
  /** Throws away this trade's draft and its undo steps. */
  discard(slug: string): void;
  /** prepare + commit, for the lab; returns the problems. */
  save(slug: string, now: number): readonly string[];
  startPractice(): void;
  /** The "All graded" capture: the queue graded as a sample. */
  gradeSample(now: number): void;
  reset(): void;
}

export type GradingStore = UseBoundStore<StoreApi<GradingState>> & {
  readonly persist?: { readonly rehydrate: () => Promise<void> | void; readonly hasHydrated?: () => boolean };
};

type StoredDrafts = Pick<GradingState, "drafts" | "draftRevs">;

/** What this tab last read from or wrote to storage for its own trades. */
interface SeenDrafts {
  /** This tab's draft and rev as last read or written (compared by reference). */
  drafts: Record<string, GradeDraft | undefined>;
  revs: Record<string, number | undefined>;
  /** Storage's copy of each draft (JSON) when this tab last read or wrote it. */
  stored: Record<string, string | undefined>;
  /** This tab's saved grade per trade as last seen (by reference), so a grade saved here clears its draft. */
  saved: Record<string, SavedGrade | undefined>;
}

/** A tab whose own edit met a newer copy from another tab: the conflict to raise, never an overwrite. */
type RaiseLocal = (slug: string, conflict: DraftConflict) => void;

function readStored(key: string): StoredDrafts | null {
  try {
    const raw = localStorage.getItem(key);
    const previous = raw ? JSON.parse(raw) as { version: number; state: StoredDrafts } : null;
    return previous?.version === 1 ? previous.state : null;
  } catch {
    // A damaged entry must not prevent the next valid edit from being stored.
    return null;
  }
}

// Live and session pages share the user's existing storage format. Each may replace only
// its own trades. Read at write time so an open replay tab can't erase newer offline edits.
// Two tabs on the same trade (#205 review) never overwrite each other's unsynced edit:
// - a trade this tab hasn't changed since it last read or wrote it keeps what storage holds now;
// - a new revision alone (a push that just landed) is written only while storage still holds the body it sent;
// - an edit or discard made on a copy another tab has since replaced is not written: storage's copy
//   stands and the panel asks which to keep (a local conflict), so nothing unsynced is lost.
// A trade graded here always clears its draft (the saved grade wins).
function draftsForStorage(key: string, trades: GradingSource["trades"], state: GradingState, seen: SeenDrafts, raise?: RaiseLocal): StoredDrafts {
  const drafts = { ...state.drafts };
  const draftRevs = { ...state.draftRevs };
  const before = readStored(key);
  const held = new Set<string>();
  for (const slug of new Set([...Object.keys(before?.drafts ?? {}), ...Object.keys(drafts), ...Object.keys(trades)])) {
    const mine = Object.hasOwn(trades, slug);
    const raw = before?.drafts?.[slug];
    const storedJson = raw === undefined ? undefined : JSON.stringify(raw);
    if (mine) {
      const bodyChanged = state.drafts[slug] !== seen.drafts[slug];
      const revChanged = state.draftRevs[slug] !== seen.revs[slug];
      const moved = storedJson !== seen.stored[slug];
      const gradedHere = state.drafts[slug] === undefined && state.saved[slug] !== undefined && state.saved[slug] !== seen.saved[slug];
      const localOpen = state.conflicts[slug]?.local === true;
      if (gradedHere) continue;
      if (localOpen) {
        held.add(slug);
      } else if (bodyChanged && moved) {
        // This tab edited (or discarded) a copy another tab has since replaced.
        held.add(slug);
        seen.stored[slug] = storedJson;
        const theirs = raw === undefined ? null : parseDraft(raw);
        const rev = before?.draftRevs?.[slug];
        raise?.(slug, { theirs, rev: Number.isInteger(rev) ? rev! : 0, local: true });
      } else if (bodyChanged) {
        continue;
      } else if (revChanged) {
        const stored = raw === undefined ? null : parseDraft(raw);
        const ours = state.drafts[slug];
        const storedIsOurs = ours === undefined ? raw === undefined : stored !== null && sameDraft(stored, ours);
        if (storedIsOurs) continue;
      }
    }
    // Another page's trade, or one of ours this tab left alone or must not write: storage's copy stands.
    delete drafts[slug];
    delete draftRevs[slug];
    if (raw === undefined) continue;
    drafts[slug] = raw;
    const rev = before?.draftRevs?.[slug];
    if (rev !== undefined) draftRevs[slug] = rev;
  }
  for (const slug of Object.keys(trades)) {
    seen.stored[slug] = drafts[slug] === undefined ? undefined : JSON.stringify(drafts[slug]);
    seen.saved[slug] = state.saved[slug];
    if (held.has(slug)) continue;
    seen.drafts[slug] = state.drafts[slug];
    seen.revs[slug] = state.draftRevs[slug];
  }
  return { drafts, draftRevs };
}

/**
 * This browser's stored drafts for trades outside this page's source, with the server rev each was
 * last synced at (0 = never reached the server). Kept for the page that grades them (`draftsForStorage`),
 * and checked against the server so drafts settled on another device don't linger (#200 review).
 */
export interface CarriedDraft {
  readonly rev: number;
  /** The stored draft as JSON, so a prune can tell a copy edited since from the one it judged. */
  readonly body: string;
}

export function carriedDrafts(key: string, trades: GradingSource["trades"]): Record<string, CarriedDraft> {
  const out: Record<string, CarriedDraft> = {};
  try {
    const raw = localStorage.getItem(key);
    const stored = raw ? JSON.parse(raw) as { version: number; state: StoredDrafts } : null;
    if (stored?.version !== 1) return out;
    for (const slug of Object.keys(stored.state.drafts ?? {})) {
      if (Object.hasOwn(trades, slug)) continue;
      const rev = stored.state.draftRevs?.[slug];
      out[slug] = { rev: Number.isInteger(rev) && rev! > 0 ? rev! : 0, body: JSON.stringify(stored.state.drafts[slug]) };
    }
  } catch {
    // Unreadable storage: nothing to prune.
  }
  return out;
}

/**
 * Removes these trades' drafts from this browser's stored copy, leaving every other draft as it is.
 * `slugs`: each as it was stored when the decision was made; one another tab has edited or synced since
 * (a different draft or rev now) is kept (#205 review).
 */
export function dropStoredDrafts(key: string, slugs: Readonly<Record<string, CarriedDraft>>): void {
  if (!Object.keys(slugs).length) return;
  try {
    const raw = localStorage.getItem(key);
    const stored = raw ? JSON.parse(raw) as { version: number; state: StoredDrafts } : null;
    if (stored?.version !== 1) return;
    const drafts = { ...stored.state.drafts };
    const draftRevs = { ...stored.state.draftRevs };
    for (const [slug, was] of Object.entries(slugs)) {
      const rev = draftRevs[slug];
      if ((Number.isInteger(rev) && rev! > 0 ? rev! : 0) !== was.rev || JSON.stringify(drafts[slug]) !== was.body) continue;
      delete drafts[slug];
      delete draftRevs[slug];
    }
    localStorage.setItem(key, JSON.stringify({ ...stored, state: { ...stored.state, drafts, draftRevs } }));
  } catch {
    // Left as it was: pruning is housekeeping, never worth losing a draft over.
  }
}

/** One grading store over a source. `persistKey`: drafts survive a reload in this browser (Q137). */
export function createGrading(src: GradingSource, opts: { readonly persistKey?: string; readonly initialHideResults?: boolean } = {}): GradingStore {
  const initial = {
    queue: src.queue,
    practice: false,
    sample: false,
    drafts: {},
    undo: {},
    saved: {},
    hideResults: opts.initialHideResults ?? false,
    revealed: {},
    lastSavedBanner: null,
    opened: {},
    revs: {},
    draftRevs: {},
    conflicts: {},
  };
  const tagValue = tagValueIn(src.library);
  const sampleDraft = (slug: string): GradeDraft => {
    const d = newDraft(src, slug);
    const model = src.models.find((m) => m.id === d.modelId)!;
    const stop = tradeOf(src, slug).sampleStop;
    const stopText = stop ? String(stop) : "";
    const outcome = gradeView(src, slug, { ...d, stopText }).outcome;
    const needed = tagsForTrade(src.library, model.id).filter((c) => c.required).map((c) => c.tags[0]!.id);
    return { ...d, stopText, results: allMet(model, {}, outcome), tagIds: needed };
  };
  const body = (set: StoreApi<GradingState>["setState"], get: StoreApi<GradingState>["getState"]): GradingState => ({
    ...initial,
    draft(slug) {
      const s = get();
      return s.drafts[slug] ?? newDraft(src, slug, s.saved, { hidden: s.hideResults && !s.revealed[slug] });
    },
    setHideResults(on) {
      set((s) => {
        if (on) return { hideResults: true, revealed: {}, lastSavedBanner: null };
        const drafts: Record<string, GradeDraft> = { ...s.drafts };
        if (s.hideResults) {
          for (const [slug, d] of Object.entries(s.drafts)) {
            if (!s.revealed[slug] && slug in src.trades) {
              drafts[slug] = withFreshAuto(src, slug, d, d, { beforeHidden: true, afterHidden: false });
            }
          }
        }
        return { hideResults: false, revealed: {}, lastSavedBanner: null, drafts };
      });
    },
    reveal(slug) {
      set((s) => {
        if (s.revealed[slug]) return s;
        const revealed = { ...s.revealed, [slug]: true };
        if (s.hideResults && slug in s.drafts && slug in src.trades) {
          const d = s.drafts[slug]!;
          const fresh = withFreshAuto(src, slug, d, d, { beforeHidden: true, afterHidden: false });
          return { revealed, drafts: { ...s.drafts, [slug]: fresh } };
        }
        return { revealed };
      });
    },
    hideAgain(slug) {
      set((s) => {
        if (!s.revealed[slug]) return s;
        const revealed = { ...s.revealed };
        delete revealed[slug];
        return { revealed };
      });
    },
    setLastSavedBanner(banner) {
      set({ lastSavedBanner: banner });
    },
    syncFromServer(server) {
      set((s) => {
        const r = reconcile(s.drafts, s.draftRevs, server, new Set(Object.keys(src.trades)));
        return { drafts: r.drafts, draftRevs: r.revs, conflicts: r.conflicts };
      });
    },
    setDraftRev(slug, rev) {
      set((s) => ({ draftRevs: { ...s.draftRevs, [slug]: rev } }));
    },
    setConflict(slug, conflict) {
      set((s) => ({ conflicts: { ...s.conflicts, [slug]: conflict } }));
    },
    useTheirs(slug) {
      const c = get().conflicts[slug];
      if (!c) return;
      set((s) => {
        const drafts = { ...s.drafts };
        const draftRevs = { ...s.draftRevs };
        const undo = { ...s.undo };
        const conflicts = { ...s.conflicts };
        delete conflicts[slug];
        delete undo[slug];
        if (c.theirs) {
          drafts[slug] = c.theirs;
          draftRevs[slug] = c.rev;
        } else {
          delete drafts[slug];
          delete draftRevs[slug];
        }
        return { drafts, draftRevs, undo, conflicts };
      });
    },
    keepMine(slug) {
      const c = get().conflicts[slug];
      if (!c) return;
      set((s) => {
        const conflicts = { ...s.conflicts };
        delete conflicts[slug];
        return { conflicts, draftRevs: { ...s.draftRevs, [slug]: c.rev } };
      });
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
    markAllMet(slug, groupId) {
      const hidden = get().hideResults && !get().revealed[slug];
      get().change(slug, (d) => {
        const found = src.models.find((m) => m.id === d.modelId);
        if (!found) return d;
        const grouped = groupId === undefined ? found : { ...found, groups: found.groups.filter((g) => g.id === groupId) };
        const model = hidden
          ? { ...grouped, groups: grouped.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => r.kind === "info" || r.appliesTo === "always") })) }
          : grouped;
        const results = allMet(model, d.results, hidden ? null : gradeView(src, slug, d).outcome);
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
    prepare(slug, now) {
      const d = get().draft(slug);
      const v = gradeView(src, slug, d);
      if (v.problems.length) return { problems: v.problems, view: v, draft: d, grade: null };
      const gradedAt = new Date(now).toISOString();
      const snapshot = v.model
        ? snapshotOf({ model: v.model, results: d.results, reasons: d.reasons, outcome: v.outcome!, discretionary: d.discretionary, gradedAt, riskCapPct: v.capPct, riskPct: v.riskPct, r: v.r.kind === "ok" ? v.r.r : null, tagValue })
        : null;
      const opened = get().opened[slug];
      const grade: SavedGrade = { snapshot, verdict: v.verdict, aPlus: v.aPlus, tagIds: v.tagIds, emotion: d.emotion, executionStars: d.executionStars ?? null, seconds: opened === undefined ? null : Math.round((now - opened) / 1000), gradedAt };
      return { problems: [], view: v, draft: d, grade };
    },
    commit(slug, grade, rev) {
      set((s) => {
        const revs = rev === undefined ? s.revs : { ...s.revs, [slug]: rev };
        const revealed = { ...s.revealed };
        delete revealed[slug];
        if (!opts.persistKey) return { saved: { ...s.saved, [slug]: grade }, revs, revealed };
        // In the app the draft is kept until saved; once saved it goes (on the server too: 0038's trigger).
        const drafts = { ...s.drafts };
        const draftRevs = { ...s.draftRevs };
        const conflicts = { ...s.conflicts };
        delete drafts[slug];
        delete draftRevs[slug];
        delete conflicts[slug];
        return { saved: { ...s.saved, [slug]: grade }, drafts, revs, draftRevs, conflicts, revealed };
      });
    },
    discard(slug) {
      set((s) => {
        const drafts = { ...s.drafts };
        const undo = { ...s.undo };
        const draftRevs = { ...s.draftRevs };
        const conflicts = { ...s.conflicts };
        delete drafts[slug];
        delete undo[slug];
        delete draftRevs[slug];
        delete conflicts[slug];
        return { drafts, undo, draftRevs, conflicts };
      });
    },
    save(slug, now) {
      const p = get().prepare(slug, now);
      if (p.problems.length || !p.grade) return p.problems;
      get().commit(slug, p.grade);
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
      set((s) => ({ ...initial, hideResults: s.hideResults, queue: src.practiceQueue ?? src.queue, practice: true }));
    },
    reset() {
      set((s) => ({ ...initial, hideResults: s.hideResults }));
    },
  });
  const key = opts.persistKey;
  if (!key) return create<GradingState>()((set, get) => body(set, get));
  // Only the drafts are kept in this browser; saved grades come back from the server. Restored after
  // the page hydrates (the provider calls rehydrate), so the server's HTML and the first render match;
  // only the current population enters the store or syncs to the server.
  const seen: SeenDrafts = { drafts: {}, revs: {}, stored: {}, saved: {} };
  // Raised after the write that found it, so the panel asks before anything is overwritten.
  // Not when the trade was graded here meanwhile (the saved grade wins and ends the draft).
  const raise: RaiseLocal = (slug, conflict) => {
    const saved = store.getState().saved[slug];
    queueMicrotask(() => {
      const s = store.getState();
      if (s.saved[slug] === saved) s.setConflict(slug, conflict);
    });
  };
  const store: GradingStore = create<GradingState>()(
    persist((set, get) => body(set, get), {
      name: key,
      version: 1,
      storage: createJSONStorage<StoredDrafts>(() => localStorage),
      skipHydration: true,
      partialize: (s) => draftsForStorage(key, src.trades, s, seen, raise),
      merge: (persisted, current) => {
        const p = persisted as Partial<StoredDrafts> | undefined;
        const kept: Record<string, GradeDraft> = {};
        for (const [slug, raw] of Object.entries(p?.drafts ?? {})) {
          if (!Object.hasOwn(src.trades, slug)) continue;
          const draft = parseDraft(raw);
          if (draft) kept[slug] = draft;
        }
        const revs = Object.fromEntries(Object.entries(p?.draftRevs ?? {}).filter(([slug, rev]) => Object.hasOwn(kept, slug) && Number.isInteger(rev) && rev >= 0));
        // What this tab now holds is what it read: until it changes one, storage's copy stands.
        for (const slug of Object.keys(src.trades)) {
          seen.drafts[slug] = kept[slug];
          seen.revs[slug] = revs[slug];
          const raw = p?.drafts?.[slug];
          seen.stored[slug] = raw === undefined ? undefined : JSON.stringify(raw);
        }
        return { ...current, drafts: kept, draftRevs: revs };
      },
    }),
  );
  // Another tab stored a draft for one of this page's trades: take it in at once, so the next edit here
  // builds on it. A trade with an open conflict or an edit not yet written here is left to the write check.
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => {
      if (e.key !== key || !store.persist?.hasHydrated?.()) return;
      let next: StoredDrafts | null = null;
      try {
        const parsed = e.newValue ? JSON.parse(e.newValue) as { version: number; state: StoredDrafts } : null;
        next = parsed?.version === 1 ? parsed.state : null;
      } catch {
        return;
      }
      const s = store.getState();
      const drafts = { ...s.drafts };
      const draftRevs = { ...s.draftRevs };
      let changed = false;
      for (const slug of Object.keys(src.trades)) {
        const raw = next?.drafts?.[slug];
        const json = raw === undefined ? undefined : JSON.stringify(raw);
        if (json === seen.stored[slug] || s.conflicts[slug]) continue;
        if (s.drafts[slug] !== seen.drafts[slug] || s.draftRevs[slug] !== seen.revs[slug]) continue;
        const draft = raw === undefined ? null : parseDraft(raw);
        const rev = next?.draftRevs?.[slug];
        if (draft) drafts[slug] = draft;
        else delete drafts[slug];
        if (draft && Number.isInteger(rev) && rev! >= 0) draftRevs[slug] = rev!;
        else delete draftRevs[slug];
        seen.drafts[slug] = drafts[slug];
        seen.revs[slug] = draftRevs[slug];
        seen.stored[slug] = json;
        changed = true;
      }
      if (changed) store.setState({ drafts, draftRevs });
    });
  }
  return store;
}

/** The next trade still to grade after this one, or null when the queue is done. */
export function nextInQueue(queue: readonly string[], saved: Readonly<Record<string, unknown>>, after?: string): string | null {
  const start = after ? queue.indexOf(after) + 1 : 0;
  return [...queue.slice(start), ...queue.slice(0, start)].find((s) => !(s in saved) && s !== after) ?? null;
}

/** Lab presets for the state routes, applied once on a fresh trade (capture and review only). */
export type GradePreset = "rule-break" | "discretionary";
export function applyPreset(src: GradingSource, slug: string, d: GradeDraft, preset: GradePreset): GradeDraft {
  const model = src.models.find((m) => m.id === d.modelId);
  if (!model) return d;
  const v = gradeView(src, slug, d);
  const results = { ...allMet(model, d.results, v.outcome) };
  const hard = model.groups.flatMap((g) => g.rules).find((x) => x.kind === "hard" && results[x.id] === "met");
  if (preset === "rule-break" && hard) return { ...d, results: { ...results, [hard.id]: "missed" }, reasons: { ...d.reasons, [hard.id]: "Sample reason, as typed in the panel." } };
  return { ...d, results, discretionary: true };
}
