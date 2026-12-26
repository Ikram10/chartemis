import { DAY_INSIGHT_KEYS, INSIGHTS, MODEL_TEMPLATES, TAG_LIBRARY_TEMPLATE, TRADE_INSIGHT_KEYS } from "@chartemis/core";
import { sectionGrades } from "./fixture-review";
import { LAB_SETTINGS } from "./trading-settings";
import type { FilterCategory } from "@/components/filter-panel";
import type { HeatMapCell } from "@/components/heat-map";
import type { CalendarDay } from "@/components/month-calendar";
import type { StarGrade } from "@/components/star-rating";
import { resultOf } from "@/components/result-badge";
import { cumulativeR, FIXTURE_TRADES, type FixtureTrade } from "./fixtures";

/** Fixture data reshaped for the components on /lab/system. Nothing here adds facts to fixtures.md. */

/** fixtures.md: "journaled no-trade days: 4 and 10 Nov". */
export const JOURNALED_NO_TRADE_DAYS = [4, 10];
export const FIXTURE_TODAY = 19;

/**
 * fixtures.md gives a journaling streak of 13 trading days. 2–18 Nov is exactly 13 trading
 * days, so every trading day before today is journaled and today (unfinished) is not yet.
 */
const isJournaled = (day: number) => day < FIXTURE_TODAY;

const dayOfMonth = (trade: FixtureTrade) => Number(trade.day.split(" ")[0]);

export function calendarDays(): Record<number, CalendarDay> {
  const days: Record<number, CalendarDay> = {};
  for (const trade of FIXTURE_TRADES) {
    const day = dayOfMonth(trade);
    const existing = days[day];
    days[day] = {
      r: (existing?.r ?? 0) + trade.r,
      trades: (existing?.trades ?? 0) + 1,
      journaled: isJournaled(day),
    };
  }
  for (const day of JOURNALED_NO_TRADE_DAYS) days[day] = { journaled: true };
  return days;
}

/** Failed-star reasons as fixtures.md states them. */
export const STATED_REASONS: Record<string, Partial<Record<number, string>>> = {
  "16 Nov": { 2: "DXY swept the London high, but the M15 close back inside came at 12:45, after the 12:36 limit." },
  // Failed-star reasons from fixtures.md, approved by Ikram on 18 Nov 2026.
  "2 Nov": { 5: "Closed by hand 10 pips in profit (+1.00R gross, +0.93R net). Option 1 was logged: a fixed 2R target with no early exit." },
  "3 Nov": {
    2: "NY Variation 2: London's liquidity was taken before New York, but the entry came without M5 manipulation after New York opened.",
    4: "Entered with a market order instead of a resting limit order.",
  },
  "11 Nov": { 5: "Stop moved to breakeven before the 2R target. NY is fixed 2R with no breakeven." },
};

/** A reviewed fixture trade's section grades (the model template's graded sections), or null. */
export function gradesFor(trade: FixtureTrade): StarGrade[] | null {
  if (!trade.reviewed) return null;
  return sectionGrades(trade.failedStars, STATED_REASONS[trade.day]);
}

/**
 * Heat-map cells for 2–19 Nov. The Progress Tracker's daily scores are not in fixtures.md,
 * so the lab shows journaled days (which the doc does give) as full cells. Placeholder.
 */
export function journalHeatMap(): HeatMapCell[] {
  const journaled = new Set([...FIXTURE_TRADES.map(dayOfMonth), ...JOURNALED_NO_TRADE_DAYS].filter(isJournaled));
  return Array.from({ length: 18 }, (_, i) => {
    const day = i + 2;
    const done = journaled.has(day);
    return {
      date: `2026-11-${String(day).padStart(2, "0")}`,
      value: done ? 1 : 0,
      label: `${day} Nov: ${done ? "journaled" : "no entry"}`,
    };
  });
}

/** Tag values of a library category (the London/NY FX template). */
const tagsOf = (id: string) => TAG_LIBRARY_TEMPLATE.find((c) => c.id === id)?.tags.map((t) => t.value) ?? [];
const labelOf = (id: string) => TAG_LIBRARY_TEMPLATE.find((c) => c.id === id)?.label ?? id;
/** Sessions that have an execution window, as their derived tags (lower case). */
const tradedSessions = () => {
  const traded = new Set(LAB_SETTINGS.executionWindows.map((w) => w.sessionId));
  return LAB_SETTINGS.sessions.filter((s) => traded.has(s.id)).map((s) => s.label.toLowerCase());
};

/**
 * The filters of design-direction §2.2: TradeZella's General list (seen in 089af181 / 67fd8c80)
 * plus Chartemis's Rule break, Automatic fail and Mood. Options come from the taxonomy
 * where one exists. Insights list the fill-based insights (5E); a day insight finds every trade of its day.
 */
export const FILTER_CATEGORIES: readonly FilterCategory[] = [
  {
    id: "general",
    label: "General",
    groups: [
      { label: "Instrument", options: ["Forex"] },
      { label: "Symbol", options: ["EUR/USD", "USD/CAD"] },
      { label: "Side", options: ["Long", "Short"] },
      { label: "Status", options: ["Win", "Loss", "Breakeven"] },
      { label: "Intraday / Multiday", options: ["Intraday", "Multiday"] },
      { label: "Open / Closed", options: ["Open", "Closed"] },
      { label: "Reviewed", options: ["Reviewed", "Unreviewed"] },
      { label: "Execution stars", options: ["5 stars", "4 stars", "3 stars", "2 stars", "1 star", "Not rated"] },
      { label: "Rule break", options: ["Rule break", "No rule break"] },
      { label: "Automatic fail", options: ["Automatic fail", "No automatic fail"] },
      { label: "R-multiple", range: { unit: "R" } },
      { label: "Entry price", range: {} },
      { label: "Exit price", range: {} },
      { label: "Position size", range: { unit: "lots" } },
      { label: "Volume", range: { unit: "lots" } },
      { label: "Mood", range: { unit: "1–10" } },
    ],
  },
  {
    id: "tags",
    label: "Tags",
    groups: [
      { label: "Setups", options: [...tagsOf("setups"), ...tagsOf("discretion")] },
      { label: "SLQ context", options: [...tagsOf("slq-trend"), ...tagsOf("slq-context")] },
      ...["trend", "poi", "premiumDiscount", "news", "mistakes"].map((id) => ({
        label: labelOf(id),
        options: tagsOf(id),
      })),
    ],
  },
  {
    id: "day-time",
    label: "Day & Time",
    groups: [
      { label: "Weekday", options: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] },
      { label: "Session", options: tradedSessions() },
      { label: "Execution window", options: LAB_SETTINGS.executionWindows.map((w) => w.label) },
    ],
  },
  // Model and strategy are one field (Ikram, 21 Nov 2026). "No model" finds discretion trades.
  { id: "model", label: "Model", groups: [{ label: "Model", options: [...MODEL_TEMPLATES.map((m) => m.name), "No model"] }] },
  {
    id: "insights",
    label: "Insights",
    groups: [
      { label: "On the trade", options: TRADE_INSIGHT_KEYS.map((k) => INSIGHTS[k].label) },
      { label: "On the day", options: DAY_INSIGHT_KEYS.map((k) => INSIGHTS[k].label) },
    ],
  },
];

/* ------------------------------ chart data, from the fixture rows ------------------------------ */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Net R and trade count per day with a trade. */
export function dailyR() {
  const days = new Map<string, { day: string; r: number; trades: number }>();
  for (const trade of FIXTURE_TRADES) {
    const existing = days.get(trade.day) ?? { day: trade.day, r: 0, trades: 0 };
    days.set(trade.day, { day: trade.day, r: existing.r + trade.r, trades: existing.trades + 1 });
  }
  return [...days.values()];
}

/** Winning, breakeven and losing days, using the same ±0.1R band as trades. */
export function dayResults() {
  const results = dailyR().map((d) => resultOf(d.r));
  return {
    wins: results.filter((r) => r === "win").length,
    breakevens: results.filter((r) => r === "breakeven").length,
    losses: results.filter((r) => r === "loss").length,
  };
}

/** Gross profit and gross loss in R. Breakeven trades are left out, as in fixtures.md. */
export function grossR() {
  const of = (result: "win" | "loss") =>
    FIXTURE_TRADES.filter((t) => resultOf(t.r) === result).reduce((sum, t) => sum + Math.abs(t.r), 0);
  return { profit: of("win"), loss: of("loss") };
}

/** Distance below the running peak of cumulative net R, per point. */
export function drawdownSeries() {
  let peak = 0;
  return cumulativeR().map((point) => {
    peak = Math.max(peak, point.cumulative);
    return { day: point.day, drawdown: point.cumulative - peak };
  });
}

/** Each trade by open time (hours since midnight, UK) against net R. */
export function timePoints() {
  return FIXTURE_TRADES.map((trade) => {
    const [hour, minute] = trade.time.split(":").map(Number) as [number, number];
    return { label: trade.day, hour: round2(hour + minute / 60), r: trade.r };
  });
}

/**
 * Health score axes and weights from docs/research/feature-parity.md ("Health score").
 * The values are PLACEHOLDERS for the lab: fixtures.md does not give them, and the formula has
 * open edge cases (handoff questions 7, 12 and 21). Nothing here is computed.
 */
export const HEALTH_PLACEHOLDER = [
  { label: "Win rate", name: "Win rate", weight: "15%", value: 50 },
  { label: "Profit factor", name: "Profit factor", weight: "25%", value: 50 },
  { label: "Avg win / avg loss", name: "Avg win / avg loss", weight: "20%", value: 50 },
  { label: "Recovery factor", name: "Recovery factor", weight: "10%", value: 50 },
  { label: "Max drawdown", name: "Max drawdown", weight: "20%", value: 50 },
  { label: "Consistency", name: "Consistency", weight: "10%", value: 50 },
] as const;
