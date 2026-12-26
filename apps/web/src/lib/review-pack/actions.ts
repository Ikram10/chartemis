"use server";

import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { JOURNAL_SCOPE, loadDataset } from "@/lib/analytics/dataset";
import { requireUser } from "@/lib/auth/user";
import { dayLabel } from "@/lib/dashboard/figures";
import { pairLabel, rangeLabel } from "@/lib/format";
import { loadReviews } from "@/lib/grading/reviews";
import { gradeView } from "@/lib/grading/view";
import { recapRange } from "@/lib/reports/recaps";
import { REVIEW_PRIVACY } from "@/lib/review/links";
import { addDays, parseMonday } from "@/lib/review/week";
import { createClient } from "@/lib/supabase/server";
import { tagLabel } from "@/lib/tags/label";
import { packGrade, type PeriodPack } from "./period";

/** Ids per request, as `lib/grading/reviews`. */
const CHUNK = 100;

/**
 * The trades behind a week's or a recap's review pack: result, stored grade and note. Loaded when you
 * press Copy, on the accounts that page reads. Reads only. Null when the trades or grades can't be
 * read, so a pack is never half full; notes that can't be read are left out and said so. In privacy mode, in
 * this tab (`hide`) or in the cookie every tab shares, the notes are never read and your typed reasons
 * are held back.
 */
export async function periodPack(kind: unknown, id: unknown, hide?: unknown): Promise<PeriodPack | null> {
  const week = kind === "week";
  await requireUser(week ? "/review" : "/reports/recaps");
  if (typeof id !== "string") return null;
  const monday = week ? parseMonday(id) : null;
  // A week is the Weekly review's; only months have a recap page.
  const month = kind === "recap" ? recapRange(id) : null;
  const period = monday ? { from: monday, to: addDays(monday, 4) } : month?.kind === "monthly" ? month : null;
  if (!period) return null;
  try {
    const dataset = await (week ? loadDataset("/review", JOURNAL_SCOPE) : loadDataset("/reports/recaps"));
    const trades = dataset.trades.filter((t) => t.day >= period.from && t.day <= period.to);
    const ids = trades.map((t) => t.id);
    const privacy = hide === true || (await cookies()).get(REVIEW_PRIVACY)?.value === "1";
    const [reviews, notes] = await Promise.all([loadReviews(ids), privacy ? new Map<string, string>() : readNotes(ids)]);
    const names = new Map(dataset.sources.models.map((m) => [m.id, m.name] as const));
    return {
      notesRead: notes !== null,
      hidden: privacy,
      trades: trades.map((t) => {
        const review = reviews.get(t.id);
        const view = review?.snapshot ? gradeView(review.snapshot, review) : null;
        const grade = review ? packGrade({ view, verdict: review.verdict, tags: review.tags, emotion: review.emotion, executionStars: review.executionStars }) : null;
        const model = view?.modelName ?? names.get(t.model ?? "");
        return {
          title: [dayLabel(t.day), `${pairLabel(t.symbol)} ${t.direction}`, model].filter(Boolean).join(" · "),
          r: t.r,
          breakevenR: t.breakevenR,
          discretionary: t.discretionary || Boolean(review?.discretionary),
          grade: grade && privacy ? { ...grade, missed: grade.missed.map((m) => ({ ...m, reason: null })) } : grade,
          context: [t.window && rangeLabel(t.window), t.session && tagLabel(t.session)].filter(Boolean).join(" · ") || null,
          note: notes?.get(t.id) ?? null,
        };
      }),
    };
  } catch (e) {
    unstable_rethrow(e);
    console.error("Review pack: the period's trades couldn't be read");
    return null;
  }
}

/** Each trade's note as text (its first 2,000 characters, more than a pack keeps); null when they can't be read. */
async function readNotes(ids: readonly string[]): Promise<ReadonlyMap<string, string> | null> {
  const db = await createClient();
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK));
  const parts = await Promise.all(chunks.map((c) => db.from("notes").select("trade_id, search_text").in("trade_id", c).is("trashed_at", null)));
  if (parts.some((p) => p.error || !p.data)) return null;
  return new Map(parts.flatMap((p) => p.data ?? []).flatMap((n) => (n.trade_id && n.search_text?.trim() ? [[n.trade_id, n.search_text] as const] : [])));
}
