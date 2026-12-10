"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import { loadTradingSettings } from "@/lib/settings/data";
import { GENERIC } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { loadReviewRules, savedLabel } from "./live";
import { isEmptyDraft, parseMonday, REVIEW_FIELDS, reviewProblems, type ReviewDraft, type SavedReview } from "./week";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNREADABLE = "That review couldn't be read. Reload the page.";
type Result = { ok: true; saved: SavedReview } | { ok: false; message: string };

/** 0035's own refusals (23514, messages we wrote) pass through; a stale rev says so; anything else is generic. */
function message(error: { code?: string; message?: string }): string {
  const m = (error.message ?? "").trim();
  if (error.code === "40001") return "This review was changed in another tab. Reload to see it, then save again.";
  if (error.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m)) return m;
  if (error.code === "28000") return "Your session has ended. Sign in again, then try once more.";
  return GENERIC;
}

/** Save a week's review (0035). The input is rebuilt here and checked in the app's words before the database checks it again. */
export async function saveWeeklyReview(monday: unknown, rev: unknown, draft: unknown): Promise<Result> {
  await requireUser("/review");
  const week = typeof monday === "string" ? parseMonday(monday) : null;
  if (!week || typeof rev !== "number" || !Number.isInteger(rev) || rev < 0 || rev > 1_000_000 || typeof draft !== "object" || draft === null) return { ok: false, message: UNREADABLE };
  const d = draft as Record<string, unknown>;
  const lines = REVIEW_FIELDS.map((f) => d[f.id]);
  if (lines.some((v) => typeof v !== "string" || v.length > 2000)) return { ok: false, message: UNREADABLE };
  const watch = d.watchRuleId;
  if (watch !== null && (typeof watch !== "string" || !UUID.test(watch))) return { ok: false, message: UNREADABLE };
  const clean: ReviewDraft = { keep: (d.keep as string).trim(), stop: (d.stop as string).trim(), try: (d.try as string).trim(), watchRuleId: watch as string | null };
  if (isEmptyDraft(clean)) return { ok: false, message: "Write a line or pick a rule to save the review." };
  const rules = await loadReviewRules("/review");
  const problems = reviewProblems(clean, new Set(rules.map((r) => r.id)));
  const first = Object.values(problems)[0];
  if (first) return { ok: false, message: first };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_weekly_review", { p_week: week, p_rev: rev, p: { keep: clean.keep || null, stop: clean.stop || null, try: clean.try || null, watchRuleId: clean.watchRuleId } });
  if (error || typeof data !== "number") return { ok: false, message: message(error ?? {}) };
  const saved = await loadTradingSettings("/review").catch(() => null);
  revalidatePath("/review", "layout");
  revalidatePath("/");
  return { ok: true, saved: { ...clean, rev: data, savedLabel: savedLabel(new Date().toISOString(), saved?.settings?.timeZone ?? "UTC") } };
}
