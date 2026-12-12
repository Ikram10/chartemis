"use server";

/**
 * Saving a grade (Phase 4C-i). The browser sends only the draft (model, flag, results, reasons,
 * tags, emotion, execution stars, a typed stop) and the seconds taken. The server reads the trade again, works the
 * grade out again through the same engine and core (`gradeView`, `snapshotOf`, `reviewPayload`,
 * `reviewProblems`), then saves the stop (if typed) and the review in one transaction (`save_review`).
 * A refusal comes back in plain words.
 */
import { LINE_BREAK, reviewPayload, reviewProblems, snapshotOf, type Emotion, type RuleResult } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/trades/input";
import { loadGradingData } from "./data";
import { gradeView, parsePrice, tagValueIn, type GradeDraft, type GradingSource } from "./engine";

export type SaveReviewResult = { readonly ok: true; readonly rev?: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const RESULTS: readonly RuleResult[] = ["met", "missed", "na"];

/** The draft, rebuilt field by field; null when anything isn't the right shape. */
function parseDraft(v: unknown): (GradeDraft & { readonly seconds: number | null }) | null {
  const o = obj(v);
  if (!o) return null;
  const results = obj(o.results);
  const reasons = obj(o.reasons);
  if (!results || !reasons || Object.keys(results).length > 500 || Object.keys(reasons).length > 500) return null;
  if (!Object.entries(results).every(([k, r]) => isUuid(k) && RESULTS.includes(r as RuleResult))) return null;
  if (!Object.entries(reasons).every(([k, r]) => isUuid(k) && typeof r === "string" && r.length <= 500 && !LINE_BREAK.test(r))) return null;
  if (!Array.isArray(o.tagIds) || o.tagIds.length > 50 || !o.tagIds.every(isUuid)) return null;
  if (!(o.modelId === null || isUuid(o.modelId)) || typeof o.discretionary !== "boolean") return null;
  if (!(o.emotion === null || typeof o.emotion === "string") || typeof o.stopText !== "string" || o.stopText.length > 30) return null;
  // Execution stars (0036): optional, a whole number 1–5; absent reads as none (a draft from before it).
  const stars = o.executionStars === undefined ? null : o.executionStars;
  if (!(stars === null || (typeof stars === "number" && Number.isInteger(stars) && stars >= 1 && stars <= 5))) return null;
  if (!(o.seconds === null || (typeof o.seconds === "number" && Number.isFinite(o.seconds) && o.seconds >= 0 && o.seconds <= 86_400))) return null;
  return {
    modelId: o.modelId as string | null,
    discretionary: o.discretionary,
    results: results as Record<string, RuleResult>,
    reasons: reasons as Record<string, string>,
    tagIds: o.tagIds as string[],
    emotion: o.emotion as Emotion | null,
    executionStars: stars as number | null,
    stopText: o.stopText,
    seconds: o.seconds as number | null,
  };
}

export async function saveReview(tradeId: unknown, rev: unknown, input: unknown): Promise<SaveReviewResult> {
  await requireUser("/grade");
  const draft = parseDraft(input);
  if (!isUuid(tradeId) || typeof rev !== "number" || !Number.isInteger(rev) || !draft) return { ok: false, message: UNREADABLE };
  // Just this trade, on any of your accounts (the grade's window doesn't matter here).
  const data = await loadGradingData(tradeId);
  const trade = data.trades[tradeId];
  if (!trade) return { ok: false, message: "This trade can't be graded: it may be archived, missed, or waiting for a pip value. Reload the page.", conflict: true };
  if (trade.rev !== rev) return { ok: false, message: "This trade was changed in another tab or window. Reload to see the latest.", conflict: true };
  const src: GradingSource = { ...data, basePath: "/grade", screenshots: false };
  const v = gradeView(src, tradeId, draft);
  if (v.problems.length) return { ok: false, message: v.problems[0]! };

  // A stop typed in the panel for a trade with no R: R and risk from core (net of costs), saved with the grade.
  let stop: { stop: number; risk: number; r: number; plannedR: number | null } | null = null;
  if (trade.rResult.kind !== "ok" && v.r.kind === "ok") {
    const price = parsePrice(draft.stopText);
    if (price === null) return { ok: false, message: UNREADABLE };
    const long = trade.direction === "Long";
    const target = trade.targetField;
    // Planned R only for a target on the profit side, as Add trade and Import work it out.
    const plannedR = target !== null && (long ? target > trade.entry : target < trade.entry) ? Math.abs(target - trade.entry) / Math.abs(trade.entry - price) : null;
    stop = { stop: price, risk: v.r.risk, r: v.r.r, plannedR };
  }

  const snapshot = v.model
    ? snapshotOf({
        model: v.model,
        results: draft.results,
        reasons: draft.reasons,
        outcome: v.outcome!,
        discretionary: draft.discretionary,
        gradedAt: new Date().toISOString(),
        riskCapPct: v.capPct,
        riskPct: v.riskPct,
        r: v.r.kind === "ok" ? v.r.r : null,
        tagValue: tagValueIn(src.library),
      })
    : null;
  const payload = reviewPayload({ tradeId, discretionary: draft.discretionary, snapshot, verdict: v.verdict, aPlus: v.aPlus, tagIds: v.tagIds, emotion: draft.emotion, executionStars: draft.executionStars ?? null, seconds: draft.seconds, stop });
  const problem = reviewProblems(payload)[0];
  if (problem) return { ok: false, message: problem };
  const supabase = await createClient();
  // One transaction: the stop (if typed), then the review.
  const { data: saved, error } = await supabase.rpc("save_review", { p: payload as unknown as Json, p_rev: rev });
  if (error || typeof saved !== "number") {
    const r = refused(error ?? {});
    return { ok: false, message: r.message, conflict: error?.code === "40001" || error?.code === "P0002" };
  }
  // The /grade queue is the browser's own this session; the other pages read the grade again.
  revalidatePath(`/trades/${tradeId}`);
  revalidatePath("/trades");
  revalidatePath("/");
  // A backtest trade's grade feeds its session and the Backtesting figures.
  revalidatePath("/backtest", "layout");
  return { ok: true, rev: saved };
}

/** The Mistakes tag a risk above your cap adds (Q120), or none. */
export async function setRiskCapTag(chosen: unknown): Promise<SaveReviewResult> {
  await requireUser("/settings/risk");
  if (!(chosen === null || isUuid(chosen))) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_risk_cap_tag", { p_tag: chosen as string });
  if (error) return { ok: false, message: refused(error).message };
  revalidatePath("/settings/risk");
  return { ok: true };
}
