/**
 * A saved review (Phase 4C, migration 0021): what `save_review` receives, built from the grading
 * panel's work, and its checks in plain words. SQL's `review_problem` refuses the same shapes in the
 * same words (supabase/tests/reviews_rls.sql checks SQL's side; review.test.ts this side).
 *
 * - One review per trade; saving again replaces it (Q136).
 * - The review sets the trade's model and Discretionary flag (Q133).
 * - A trade must have R to be graded (CLAUDE.md non-negotiable 2: no R, no result to keep).
 * - With a model, the snapshot is the record (rules as graded, score, verdict, risk cap); a
 *   discretionary trade with no model keeps no snapshot, only its verdict and tags.
 */
import { LINE_BREAK } from "./types";
import type { RuleResult, Verdict } from "./grade";
import type { GradeSnapshot } from "./snapshot";

export interface ReviewPayload {
  readonly tradeId: string;
  readonly modelId: string | null;
  readonly discretionary: boolean;
  readonly snapshot: GradeSnapshot | null;
  readonly verdict: Verdict;
  readonly aPlus: boolean;
  /** Each graded rule's result, and its reason where one was typed. */
  readonly results: readonly { readonly ruleId: string; readonly result: RuleResult; readonly reason: string | null }[];
  /** Every tag on the trade after grading: picked by hand, plus the Mistakes tags missed rules add. */
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  /** The trader's own 1–5 rating of the execution (12 Dec 2026, 0036); never part of the verdict. */
  readonly executionStars: number | null;
  /** Seconds from opening the trade in the panel to saving it; null when not timed. */
  readonly seconds: number | null;
  /** The stop typed in the panel for a trade that had none: saved with the review, in one transaction. */
  readonly stop?: { readonly stop: number; readonly risk: number; readonly r: number; readonly plannedR: number | null } | null;
}

/** 0036's words for a rating out of range. */
export const EXECUTION_STARS_PROBLEM = "Execution stars are a whole number from 1 to 5.";

export const REVIEW_LIMITS = { reason: 500, tags: 50, seconds: 86_400 } as const;

/** The twelve emotions (master-plan §1; 0021 lists the same). A test keeps them equal to `RULES.emotions`. */
export const REVIEW_EMOTIONS = ["Calm", "Focused", "Confident", "Patient", "Anxious", "Frustrated", "Impatient", "FOMO", "Overconfident", "Fearful", "Tired", "Bored"] as const;
const EMOTIONS: readonly string[] = REVIEW_EMOTIONS;
type Emotion = (typeof REVIEW_EMOTIONS)[number];
const VERDICTS: readonly Verdict[] = ["ok", "rule-break", "discretionary", "open"];
const RESULTS: readonly RuleResult[] = ["met", "missed", "na"];

/** The review built from a graded snapshot (or none for a discretionary trade with no model). */
export function reviewPayload(input: {
  readonly tradeId: string;
  readonly discretionary: boolean;
  readonly snapshot: GradeSnapshot | null;
  readonly verdict: Verdict;
  readonly aPlus: boolean;
  readonly tagIds: readonly string[];
  readonly emotion: Emotion | null;
  readonly executionStars?: number | null;
  readonly seconds: number | null;
  readonly stop?: ReviewPayload["stop"];
}): ReviewPayload {
  const results = (input.snapshot?.groups ?? []).flatMap((g) =>
    g.rules.flatMap((r) => (r.result === "undecided" || r.kind === "info" ? [] : [{ ruleId: r.id, result: r.result, reason: r.reason?.trim() ? r.reason.trim() : null }])),
  );
  return {
    tradeId: input.tradeId,
    modelId: input.snapshot?.model.id ?? null,
    discretionary: input.discretionary,
    snapshot: input.snapshot,
    verdict: input.verdict,
    aPlus: input.aPlus,
    results,
    tagIds: [...new Set(input.tagIds)],
    emotion: input.emotion,
    executionStars: input.executionStars ?? null,
    seconds: input.seconds === null ? null : Math.max(0, Math.round(input.seconds)),
    stop: input.stop ?? null,
  };
}

/**
 * What makes a review payload unsaveable, in the words 0021 uses, first problem first. The panel's
 * own checks (`saveProblems`) come before this; these catch a payload that was tampered with.
 */
export function reviewProblems(p: ReviewPayload): string[] {
  const out: string[] = [];
  if (!p.modelId && !p.discretionary) out.push("Pick a model, or turn on Discretionary.");
  if (p.snapshot && p.snapshot.model.id !== p.modelId) out.push("The snapshot names another model.");
  if (!p.snapshot && p.modelId) out.push("A review on a model keeps its snapshot.");
  if (!VERDICTS.includes(p.verdict) || p.verdict === "open") out.push("A saved review has a verdict.");
  if (p.snapshot && p.snapshot.verdict !== p.verdict) out.push("The verdict differs from the snapshot's.");
  if (p.discretionary !== (p.verdict === "discretionary")) out.push("A discretionary trade's verdict is Discretionary.");
  if (p.aPlus && p.verdict !== "ok") out.push("Only a trade within the rules can be A+.");
  const snapshotRules = new Map((p.snapshot?.groups ?? []).flatMap((g) => g.rules.map((r) => [r.id, r] as const)));
  const seen = new Set<string>();
  for (const r of p.results) {
    if (seen.has(r.ruleId)) out.push("A rule is graded twice.");
    seen.add(r.ruleId);
    const s = snapshotRules.get(r.ruleId);
    if (!s || !RESULTS.includes(r.result) || s.result !== r.result) out.push("A rule's result differs from the snapshot's.");
    if (r.reason !== null && (r.reason.length < 1 || r.reason.length > REVIEW_LIMITS.reason || LINE_BREAK.test(r.reason))) out.push(`A reason is one line of up to ${REVIEW_LIMITS.reason} characters.`);
  }
  if (new Set(p.tagIds).size !== p.tagIds.length || p.tagIds.length > REVIEW_LIMITS.tags) out.push(`Up to ${REVIEW_LIMITS.tags} tags, each once.`);
  if (p.emotion !== null && !EMOTIONS.includes(p.emotion)) out.push("That emotion isn't one of the twelve.");
  if (p.executionStars !== null && (!Number.isInteger(p.executionStars) || p.executionStars < 1 || p.executionStars > 5)) out.push(EXECUTION_STARS_PROBLEM);
  if (p.seconds !== null && (!Number.isInteger(p.seconds) || p.seconds < 0 || p.seconds > REVIEW_LIMITS.seconds)) out.push("The time taken is out of range.");
  // A missed hard rule is a rule break unless the trade is discretionary (Q18, Q101); 0021 refuses it too.
  if (p.verdict === "ok" && (p.snapshot?.groups ?? []).some((g) => g.rules.some((r) => r.kind === "hard" && r.result === "missed")))
    out.push("A missed hard rule makes the verdict Rule break.");
  return [...new Set(out)];
}
