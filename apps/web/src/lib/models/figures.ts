import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { loadSelection } from "@/lib/accounts/data";
import { disciplineOf, ruleStats, sectionRate } from "@/lib/grading/figures";
import { excursionBreaks } from "@/lib/grading/data-flag";
import { loadReviews } from "@/lib/grading/reviews";
import { createClient } from "@/lib/supabase/server";
import { readAll } from "@/lib/trades/ledger";
import { MODEL_TRADES_SHOWN, type ModelFiguresData } from "./figures-data";

/**
 * Each model's figures from real trades (4C-ii), on the selected accounts, for the Models pages:
 * - the header's stats over the model's closed live trades (graded or not), in R and pips (money
 *   waits for a view-mode switch on Models, so Q93 can't be broken here);
 * - Discipline, rule figures with rule cost, section rates and the Trades tab over the trades
 *   graded against it, each read from its own snapshot (non-negotiable 3).
 * Reads only; the caller has checked the user. Paged past PostgREST's 1000 rows; cached per request.
 * The Trades tab lists the newest MODEL_TRADES_SHOWN; Discipline counts every graded trade. A failed
 * read throws: pages call `tryLoadModelFigures`.
 */
export const loadModelFigures = cache(async (timeZone: string): Promise<Readonly<Record<string, ModelFiguresData>>> => {
  const { selection } = await loadSelection();
  const accountIds = selection.accounts.map((a) => a.id);
  if (!accountIds.length) return {};
  const supabase = await createClient();
  const [rows, missedRows] = await Promise.all([
    readAll((f, t) =>
      supabase
        .from("trades")
        .select("id, account_id, model_id, symbol, direction, opened_at, closed_at, net, r, r_status, result, pips, mae, mfe")
        .in("account_id", accountIds)
        .is("archived_at", null)
        .eq("trade_type", "live")
        .not("closed_at", "is", null)
        .not("model_id", "is", null)
        // Discretionary trades are shown apart from the model's rule-following ones by default (Q101).
        .eq("discretionary", false)
        .order("closed_at")
        .order("id")
        .range(f, t),
    ),
    readAll((f, t) =>
      supabase
        .from("trades")
        .select("id, model_id, symbol, direction, opened_at, entry, stop, target, planned_r")
        .in("account_id", accountIds)
        .is("archived_at", null)
        .eq("trade_type", "missed")
        .not("model_id", "is", null)
        .order("opened_at", { ascending: false })
        .order("id")
        .range(f, t),
    ),
  ]);
  if (!rows || !missedRows) throw new Error("Could not read your trades");
  const reviews = await loadReviews(rows.map((r) => r.id));
  const broken = await excursionBreaks(rows.filter((r) => reviews.has(r.id)));
  const dayLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone });
  const pairOf = (symbol: string) => (symbol.length === 6 ? `${symbol.slice(0, 3)}/${symbol.slice(3)}` : symbol);

  const byModel = new Map<string, typeof rows>();
  for (const r of rows) byModel.set(r.model_id!, [...(byModel.get(r.model_id!) ?? []), r]);
  const missedByModel = new Map<string, typeof missedRows>();
  for (const r of missedRows) missedByModel.set(r.model_id!, [...(missedByModel.get(r.model_id!) ?? []), r]);

  const modelIds = new Set([...byModel.keys(), ...missedByModel.keys()]);
  const out: Record<string, ModelFiguresData> = {};
  for (const modelId of modelIds) {
    const trades = byModel.get(modelId) ?? [];
    const missed = (missedByModel.get(modelId) ?? []).slice(0, MODEL_TRADES_SHOWN).map((t) => ({
      key: t.id,
      day: dayLabel.format(new Date(t.opened_at)),
      href: `/trades/${t.id}`,
      pair: pairOf(t.symbol),
      direction: t.direction === "short" ? "Short" : "Long",
      entry: t.entry,
      stop: t.stop,
      target: t.target,
      plannedR: t.planned_r,
    }));
    // Each trade's result is the stored one, decided on its own account's band (as the trade table).
    const withR = trades.filter((t) => t.r !== null && t.result !== null);
    const sumR = (want: string) => withR.filter((t) => t.result === want).reduce((n, t) => n + t.r!, 0);
    const wins = withR.filter((t) => t.result === "win").length;
    const lost = Math.abs(sumR("loss"));
    // Graded against this model: its own snapshot names the model (a re-grade to another model moves it).
    const graded = trades.flatMap((t) => {
      const review = reviews.get(t.id);
      return review?.snapshot && review.snapshot.model.id === modelId && !review.discretionary ? [{ t, review, snapshot: review.snapshot }] : [];
    });
    const sectionIds = [...new Set(graded.flatMap((g) => g.snapshot.groups.filter((x) => x.graded).map((x) => x.id)))];
    out[modelId] = {
      stats: trades.length
        ? {
            trades: trades.length,
            net: { r: withR.reduce((n, t) => n + t.r!, 0), usd: 0, pips: trades.reduce((n, t) => n + (t.pips ?? 0), 0) },
            winRatePct: withR.length ? (wins / withR.length) * 100 : null,
            profitFactor: lost === 0 ? null : sumR("win") / lost,
            wins,
            breakevens: withR.filter((t) => t.result === "breakeven").length,
            losses: withR.filter((t) => t.result === "loss").length,
          }
        : null,
      discipline: disciplineOf(graded),
      rules: [...ruleStats(graded)].map(([id, f]) => [id, f] as const),
      sections: Object.fromEntries(sectionIds.map((id) => [id, sectionRate(graded, id)])),
      trades: [...graded]
        .sort((a, b) => (a.t.opened_at < b.t.opened_at ? 1 : -1))
        .slice(0, MODEL_TRADES_SHOWN)
        .map(({ t, review, snapshot }) => ({
          key: t.id,
          day: dayLabel.format(new Date(t.closed_at!)),
          href: `/trades/${t.id}`,
          pair: pairOf(t.symbol),
          direction: t.direction === "short" ? "Short" : "Long",
          // No R as graded is "—", never 0R (non-negotiable 2).
          r: snapshot.r,
          passed: snapshot.score.passed,
          total: snapshot.score.total,
          verdict: review.verdict,
          // Q80: as the trade page, no laurel while a data flag is unresolved.
          aPlus: review.aPlus && t.r_status === "ok" && !broken.has(t.id),
        })),
      missed,
    };
  }
  return out;
});

/** Null when the figures couldn't be read: Models still shows your models and rules. */
export async function tryLoadModelFigures(timeZone: string): Promise<Readonly<Record<string, ModelFiguresData>> | null> {
  try {
    return await loadModelFigures(timeZone);
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

/** The list draws only each model's headline figures: its trades stay on the server. */
export const listFigures = (all: Readonly<Record<string, ModelFiguresData>>): Readonly<Record<string, ModelFiguresData>> =>
  Object.fromEntries(Object.entries(all).map(([id, f]) => [id, { ...f, trades: [], missed: [] }]));
