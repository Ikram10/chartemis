/**
 * The real trade page in the lab (4B-iii-b): fixture trades mapped to the shape the server loader
 * gives (`LiveTrade`), with running P&L through the same core `runningPoints`. Nothing is saved.
 */
import { runningPoints } from "@chartemis/core";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { FTMO_ACCOUNT } from "./settings-data";
import { LAB_PIP_SIZE } from "./trading-settings";
import { TRADE_PAGES, type TradePageData } from "./trade-page-data";

const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function liveOf(t: TradePageData, i: number): LiveTrade {
  const direction = t.direction === "Long" ? "long" : "short";
  const ok = t.rResult.kind === "ok" ? t.rResult : null;
  const exits = t.executions.filter((e) => e.gross !== null);
  const opening = direction === "long" ? "buy" : "sell";
  return {
    id: UUID(i + 1),
    rev: 1,
    symbol: t.pair.replace("/", ""),
    direction,
    tradeType: "live",
    accountName: FTMO_ACCOUNT.name,
    currency: FTMO_ACCOUNT.currency,
    baseBalance: FTMO_ACCOUNT.baseBalance,
    breakevenR: FTMO_ACCOUNT.breakevenR,
    modelName: t.model,
    discretionary: false,
    source: "ctrader",
    timeZone: "Europe/London",
    dateLabel: t.dateLabel,
    openTime: t.openTime.length === 5 ? `${t.openTime}:00` : t.openTime,
    closeTime: t.closeTime.length === 5 ? `${t.closeTime}:00` : t.closeTime,
    entry: t.entry,
    exit: t.avgExit,
    lots: t.lots,
    stop: t.stopField,
    target: t.targetField,
    rStatus: ok ? "ok" : t.rResult.kind === "invalid-stop" ? "invalid-stop" : "no-stop",
    r: ok ? ok.r : null,
    risk: ok ? ok.risk : null,
    plannedR: t.plannedR,
    gross: t.gross,
    commission: t.commission,
    swap: t.swap,
    net: t.net,
    pips: t.pips,
    session: t.session,
    window: t.window,
    mae: t.excursion?.mae ?? null,
    mfe: t.excursion?.mfe ?? null,
    fills: t.executions.map((e) => ({
      side: e.side === "Buy" ? "buy" : "sell",
      when: `${t.dateLabel.replace(/^\w+, /, "")}, ${e.time.length === 5 ? `${e.time}:00` : e.time}`,
      time: e.time.length === 5 ? `${e.time}:00` : e.time,
      price: e.price,
      lots: e.lots,
      commission: (t.commission * e.lots) / (2 * t.lots),
      swap: 0,
      opening: (e.side === "Buy" ? "buy" : "sell") === opening,
    })),
    pipValuePerLot: t.pipValuePerLot,
    running: runningPoints({
      direction,
      entry: t.entry,
      entryTime: t.openTime,
      lots: t.lots,
      pipSize: LAB_PIP_SIZE,
      pipValuePerLot: t.pipValuePerLot,
      costs: t.commission,
      exits: exits.map((e) => ({ time: e.time, label: e.label, price: e.price, lots: e.lots })),
      net: t.net,
    }),
    prevId: i > 0 ? UUID(i) : null,
    nextId: i < TRADE_PAGES.length - 1 ? UUID(i + 2) : null,
  };
}

/** The lab's real-page trades by fixture slug ("19-nov", "12-oct"). */
export function labLiveTrade(slug: string): LiveTrade | null {
  const i = TRADE_PAGES.findIndex((t) => t.slug === slug);
  return i < 0 ? null : liveOf(TRADE_PAGES[i]!, i);
}
