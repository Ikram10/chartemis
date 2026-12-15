/**
 * The fixture month as the real trade list reads it (`TradeListRow`), for the lab's real Day and
 * Week views (4B-iii-b-2). Times are UK wall clock → instants; nothing is saved.
 */
import { parseWallTime, TZ_UK } from "@chartemis/core";
import { gradeView, ratingOf } from "@/lib/grading/view";
import type { TradeListRow } from "@/lib/trades/mapping";
import type { PeriodAccount } from "@/lib/trades/periods";
import { FIXTURE_TRADES } from "./fixtures";
import { gradedTrades, isAPlusSnapshot, TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { FTMO_ACCOUNT } from "./settings-data";
import { labExecutionStarsFor } from "./execution-stars-fixtures";

const iso = (wall: string) => {
  const p = parseWallTime(wall, TZ_UK);
  if (!p.ok) throw new Error(`Fixture time "${wall}" is not a UK time`);
  return p.at.toISOString();
};

export const LAB_LIST_ACCOUNT: PeriodAccount = {
  id: FTMO_ACCOUNT.id,
  currency: FTMO_ACCOUNT.currency,
  breakevenR: FTMO_ACCOUNT.breakevenR,
  startBalance: FTMO_ACCOUNT.baseBalance,
};

export const LAB_LIST_ROWS: readonly TradeListRow[] = FIXTURE_TRADES.map((t, i) => ({
  id: `00000000-0000-4000-9000-${String(i + 1).padStart(12, "0")}`,
  accountId: FTMO_ACCOUNT.id,
  symbol: t.pair.replace("/", ""),
  instrumentId: t.pair.replace("/", ""),
  direction: t.direction === "Long" ? "long" : "short",
  tradeType: "live",
  openedAt: iso(t.openedAt.length === 16 ? `${t.openedAt}:00` : t.openedAt),
  modelName: t.model,
  discretionary: false,
  window: t.window,
  net: t.net,
  r: t.r,
  rStatus: "ok",
  result: Math.abs(t.r) <= FTMO_ACCOUNT.breakevenR ? "breakeven" : t.r > 0 ? "win" : "loss",
  source: "ctrader",
  stop: t.stop,
  entry: t.entry,
  closedAt: iso(`${t.openedAt.slice(0, 10)}T${t.closedAt.length === 5 ? `${t.closedAt}:00` : t.closedAt}`),
  gross: t.gross,
  commission: t.commission,
  swap: 0,
  lots: t.lots,
  pips: t.pips,
  // The fixture review as a stored grade (4C-ii); 19 Nov is not graded yet.
  ...(() => {
    const g = gradedTrades(TEMPLATE_OF_FIXTURE[t.model]).find((x) => x.trade.day === t.day);
    return { graded: !!g, rating: g ? ratingOf(gradeView(g.snapshot, { verdict: g.snapshot.verdict === "open" ? "ok" : g.snapshot.verdict, aPlus: isAPlusSnapshot(g.snapshot) }), false, labExecutionStarsFor(t.openedAt.slice(0, 10)) ?? null) : null };
  })(),
}));

/** Each list row's lab trade id (the fixture day's slug, as the analytics trades use), for the URL's filters (N05). */
export const LAB_LIST_SLUG: ReadonlyMap<string, string> = new Map(LAB_LIST_ROWS.map((r, i) => [r.id, FIXTURE_TRADES[i]!.day.toLowerCase().replace(" ", "-")]));
