import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { reportStats, type StatTrade } from "@chartemis/core";
import { loadSelection } from "@/lib/accounts/data";
import { disciplineOf, ruleStats, sectionRate } from "@/lib/grading/figures";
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
  const rows = await readAll((f, t) =>
    supabase
      .from("trades")
      .select("id, account_id, model_id, symbol, direction, opened_at, closed_at, net, gross, commission, swap, r, risk, lots, pips, planned_r")
      .in("account_id", accountIds)
      .is("archived_at", null)
      .eq("trade_type", "live")
      .not("closed_at", "is", null)
      .not("model_id", "is", null)
      .order("closed_at")
      .order("id")
      .range(f, t),
  );
  if (!rows) throw new Error("Could not read your trades");
  const reviews = await loadReviews(rows.map((r) => r.id));
  const dayLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone });
  // Each trade's result against the band the accounts share, else ±0.1R (as the Dashboard's days).
  const thresholds = new Set(selection.accounts.map((a) => a.breakevenR));
  const breakevenR = thresholds.size === 1 ? [...thresholds][0]! : 0.1;

  const byModel = new Map<string, typeof rows>();
  for (const r of rows) byModel.set(r.model_id!, [...(byModel.get(r.model_id!) ?? []), r]);
  const out: Record<string, ModelFiguresData> = {};
  for (const [modelId, trades] of byModel) {
    const stat: StatTrade[] = trades.map((t) => ({
      r: t.r,
      risk: t.risk,
      net: t.net ?? 0,
      gross: t.gross ?? 0,
      commission: t.commission,
      swap: t.swap,
      lots: t.lots ?? 0,
      pips: t.pips ?? 0,
      direction: t.direction === "short" ? "short" : "long",
      openedAt: new Date(t.opened_at),
      closedAt: new Date(t.closed_at!),
      plannedR: t.planned_r,
    }));
    const s = reportStats(stat, breakevenR);
    // Graded against this model: its own snapshot names the model (a re-grade to another model moves it).
    const graded = trades.flatMap((t) => {
      const review = reviews.get(t.id);
      return review?.snapshot && review.snapshot.model.id === modelId ? [{ t, review, snapshot: review.snapshot }] : [];
    });
    const sectionIds = [...new Set(graded.flatMap((g) => g.snapshot.groups.filter((x) => x.graded).map((x) => x.id)))];
    out[modelId] = {
      stats: {
        trades: s.trades,
        net: { r: s.net.r, usd: 0, pips: s.net.pips },
        winRatePct: s.winRatePct,
        profitFactor: s.profitFactor,
        wins: s.wins,
        breakevens: s.breakevens,
        losses: s.losses,
      },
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
          pair: t.symbol.length === 6 ? `${t.symbol.slice(0, 3)}/${t.symbol.slice(3)}` : t.symbol,
          direction: t.direction === "short" ? "Short" : "Long",
          // No R as graded is "—", never 0R (non-negotiable 2).
          r: snapshot.r,
          passed: snapshot.score.passed,
          total: snapshot.score.total,
          verdict: review.verdict,
          aPlus: review.aPlus,
        })),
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
  Object.fromEntries(Object.entries(all).map(([id, f]) => [id, { ...f, trades: [] }]));
