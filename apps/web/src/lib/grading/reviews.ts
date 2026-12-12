import "server-only";
import { unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readAll } from "@/lib/trades/ledger";
import { isVerdict, snapshotFrom, type StoredReview, type StoredTag } from "./stored";

/** Ids per request: 100 uuids keep the query string near 4 KB, well under proxies' 8 KB request line. */
const CHUNK = 100;

const must = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
  const rows = await readAll(page);
  if (!rows) throw new Error("Could not read your grades");
  return rows;
};

/**
 * The stored grades of these trades (4C-ii), by trade id; a trade with no grade has no entry. Reads
 * only, scoped by RLS to the signed-in user; the caller has checked the user and read the trades.
 * Each read is paged past PostgREST's 1000 rows; a failed read throws, never a partial map. Grades
 * are for display, so pages call `tryLoadReviews` and show the rest of the page without them.
 */
export async function loadReviews(tradeIds: readonly string[]): Promise<ReadonlyMap<string, StoredReview>> {
  const out = new Map<string, StoredReview>();
  if (!tradeIds.length) return out;
  const supabase = await createClient();
  const chunks: string[][] = [];
  for (let i = 0; i < tradeIds.length; i += CHUNK) chunks.push(tradeIds.slice(i, i + CHUNK));
  // Every chunk at once (each is three paged reads), so a long list costs one round of trips, not one per chunk.
  const parts = await Promise.all(chunks.map(async (ids) => Promise.all([
      must((f, to) =>
        supabase
          .from("trade_reviews")
          .select("trade_id, model_id, discretionary, verdict, a_plus, score_basis, score_passed, score_total, snapshot, emotion, execution_stars, graded_at, graded_r, graded_net, graded_lots, graded_closed_at")
          .in("trade_id", ids)
          .order("trade_id")
          .range(f, to),
      ),
      must((f, to) => supabase.from("trade_rule_results").select("trade_id, rule_id, reason").in("trade_id", ids).not("reason", "is", null).order("trade_id").order("rule_id").range(f, to)),
      must((f, to) => supabase.from("trade_tags").select("trade_id, tag_id").in("trade_id", ids).order("trade_id").order("tag_id").range(f, to)),
    ])));
  const reviews = parts.flatMap((p) => p[0]);
  const results = parts.flatMap((p) => p[1]);
  const tagRows = parts.flatMap((p) => p[2]);
  // The tags named, with their category, read once (archived ones too: a past grade keeps its tags).
  const tagIds = [...new Set(tagRows.map((t) => t.tag_id))];
  const tagOf = new Map<string, StoredTag>();
  for (let i = 0; i < tagIds.length; i += CHUNK) {
    const ids = tagIds.slice(i, i + CHUNK);
    const tags = await must((f, to) => supabase.from("tags").select("id, value, description, category_id").in("id", ids).order("id").range(f, to));
    const cats = await must((f, to) =>
      supabase
        .from("tag_categories")
        .select("id, label")
        .in("id", [...new Set(tags.map((t) => t.category_id))])
        .order("id")
        .range(f, to),
    );
    const label = new Map(cats.map((c) => [c.id, c.label]));
    for (const t of tags) tagOf.set(t.id, { id: t.id, value: t.value, description: t.description, category: label.get(t.category_id) ?? "" });
  }
  const reasonsOf = new Map<string, Record<string, string>>();
  for (const x of results) if (x.reason) reasonsOf.set(x.trade_id, { ...reasonsOf.get(x.trade_id), [x.rule_id]: x.reason });
  const tagsOf = new Map<string, StoredTag[]>();
  for (const t of tagRows) {
    const tag = tagOf.get(t.tag_id);
    if (tag) tagsOf.set(t.trade_id, [...(tagsOf.get(t.trade_id) ?? []), tag]);
  }
  for (const r of reviews) {
    if (!isVerdict(r.verdict)) continue;
    out.set(r.trade_id, {
      snapshot: snapshotFrom(r.snapshot),
      verdict: r.verdict,
      aPlus: r.a_plus,
      score: r.score_basis !== null && r.score_passed !== null && r.score_total !== null ? { basis: r.score_basis, passed: r.score_passed, total: r.score_total } : null,
      discretionary: r.discretionary,
      modelId: r.model_id,
      emotion: r.emotion,
      executionStars: r.execution_stars ?? null,
      gradedAt: r.graded_at,
      tags: tagsOf.get(r.trade_id) ?? [],
      reasons: reasonsOf.get(r.trade_id) ?? {},
      gradedAs: { r: r.graded_r, net: r.graded_net, lots: r.graded_lots, closedAt: r.graded_closed_at },
    });
  }
  return out;
}

/** For pages where grades are one part: null when they couldn't be read (the page says so and shows the rest). */
export async function tryLoadReviews(tradeIds: readonly string[]): Promise<ReadonlyMap<string, StoredReview> | null> {
  try {
    return await loadReviews(tradeIds);
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}
