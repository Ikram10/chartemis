/**
 * The real trade page in the lab (4B-iii-b): fixture trades mapped to the shape the server loader
 * gives (`LiveTrade`), with running P&L through the same core `runningPoints`. Nothing is saved.
 */
import { runningPoints } from "@chartemis/core";
import { gradeView } from "@/lib/grading/view";
import type { LiveGrade, LiveTrade } from "@/lib/trades/trade-page";
import { gradedTrades, isAPlusSnapshot, SLUG_OF_TEMPLATE, TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { FIXTURE_TAG_CATEGORIES } from "./fixture-tags";
import { FTMO_ACCOUNT } from "./settings-data";
import { LAB_PIP_SIZE } from "./trading-settings";
import { TRADE_PAGES, type TradePageData } from "./trade-page-data";
import { labExecutionStarsFor } from "./execution-stars-fixtures";

/** The app's grades name a tag's category by its label. Mistakes keeps its id: the chip reads it for its amber edge. */
const LABEL = new Map<string, string>([["model", "Model"], ...FIXTURE_TAG_CATEGORIES.filter((c) => c.id !== "mistakes").map((c) => [c.id, c.label] as const)]);

const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** The fixture review as a stored grade: its snapshot (graded once against its template), its tags and verdict. */
function gradeOf(t: TradePageData): LiveGrade | null {
  const graded = gradedTrades(TEMPLATE_OF_FIXTURE[t.model]).find((g) => g.trade.day === t.day);
  if (!graded) return null;
  return {
    view: gradeView(graded.snapshot, { verdict: graded.snapshot.verdict === "open" ? "ok" : graded.snapshot.verdict, aPlus: isAPlusSnapshot(graded.snapshot) }),
    verdict: graded.snapshot.verdict === "open" ? "ok" : graded.snapshot.verdict,
    aPlus: isAPlusSnapshot(graded.snapshot),
    tags: t.tags.map((tag, i) => ({ id: `tag-${i}`, value: tag.value, category: LABEL.get(tag.category) ?? tag.category, description: null })),
    emotion: null,
    executionStars: labExecutionStarsFor(graded.trade.openedAt.slice(0, 10)) ?? null,
    // The fixture snapshot keeps the close's clock time only; the page shows a date, so give it one (UK, November = UTC).
    gradedAt: `${graded.trade.openedAt.slice(0, 10)}T${graded.trade.closedAt}:00Z`,
    // 13 Nov shows the Q134 note: new closes joined after it was graded (a lab state).
    changedSince: t.day === "13 Nov",
  };
}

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
    accountActive: true,
    currency: FTMO_ACCOUNT.currency,
    baseBalance: FTMO_ACCOUNT.baseBalance,
    breakevenR: FTMO_ACCOUNT.breakevenR,
    modelName: t.model,
    modelSlug: SLUG_OF_TEMPLATE[TEMPLATE_OF_FIXTURE[t.model]],
    grade: gradeOf(t),
    discretionary: false,
    source: "ctrader",
    timeZone: "Europe/London",
    dateLabel: t.dateLabel,
    openTime: t.openTime.length === 5 ? `${t.openTime}:00` : t.openTime,
    closeTime: t.closeTime.length === 5 ? `${t.closeTime}:00` : t.closeTime,
    held: null,
    entry: t.entry,
    exit: t.avgExit,
    exitReason: null,
    lots: t.lots,
    stop: t.stopField,
    // The lab shows one imported stop still unconfirmed (17 Nov); the rest read as confirmed.
    stopSource: t.stopField === null ? null : t.day === "17 Nov" ? "inferred" : "typed",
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
    sessionLabel: t.session ? t.session.replace(/\b\w/g, (c) => c.toUpperCase()) : null,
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
      gross: e.gross,
    })),
    pipValuePerLot: t.pipValuePerLot,
    fx: null,
    priceDigits: 5,
    pipSize: 0.0001,
    entryPipValuePerLot: t.pipValuePerLot,
    sizeSpec: {},
    instrumentKnown: true,
    noRunning: null,
    closeImports: 1,
    undoableImport: i === TRADE_PAGES.length - 1 ? "history.csv" : null,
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

/** The lab's links: prev / next stay in the lab. */
export const LAB_TRADE_LINKS = {
  trade: (id: string) => `/lab/app-shell/trade/${TRADE_PAGES[Number(id.slice(-12)) - 1]?.slug ?? ""}`,
  all: "/lab/app-shell/with-trades",
  grade: (id: string) => `/lab/grade/${TRADE_PAGES[Number(id.slice(-12)) - 1]?.slug ?? ""}`,
  model: (slug: string) => `/lab/models/${slug}`,
};

/** The lab's real-page trades by fixture slug ("19-nov", "12-oct"). */
export function labLiveTrade(slug: string): LiveTrade | null {
  // "19-nov-contracts" (V1.2 P0-2): the same trade in a future's words (contracts, ticks), to show the labels.
  const contracts = slug.endsWith("-contracts");
  const i = TRADE_PAGES.findIndex((t) => t.slug === (contracts ? slug.replace(/-contracts$/, "") : slug));
  if (i < 0) return null;
  const trade = liveOf(TRADE_PAGES[i]!, i);
  return contracts ? { ...trade, symbol: "6E", sizeSpec: { unit: "contract", stepName: "tick", sizeStep: 1, minSize: 1 } } : trade;
}
