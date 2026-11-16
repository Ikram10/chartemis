import { RUBRIC_STARS, TAXONOMY, type StarNumber } from "@chartemis/core";
import type { FilterCategory } from "@/components/filter-panel";
import type { HeatMapCell } from "@/components/heat-map";
import type { CalendarDay } from "@/components/month-calendar";
import type { StarGrade } from "@/components/star-rating";
import { FIXTURE_TRADES, type FixtureTrade } from "./fixtures";

/** Fixture data reshaped for the components on /lab/system. Nothing here adds facts to fixtures.md. */

/** fixtures.md: "journaled no-trade days: 4 and 10 Nov". */
const JOURNALED_NO_TRADE_DAYS = [4, 10];
export const FIXTURE_TODAY = 19;

const dayOfMonth = (trade: FixtureTrade) => Number(trade.day.split(" ")[0]);

export function calendarDays(): Record<number, CalendarDay> {
  const days: Record<number, CalendarDay> = {};
  for (const trade of FIXTURE_TRADES) {
    const day = dayOfMonth(trade);
    const existing = days[day];
    days[day] = {
      r: Math.round(((existing?.r ?? 0) + trade.r) * 100) / 100,
      trades: (existing?.trades ?? 0) + 1,
      journaled: true,
    };
  }
  for (const day of JOURNALED_NO_TRADE_DAYS) days[day] = { journaled: true };
  return days;
}

/** Reasons that fixtures.md actually states. Other failed stars have no reason in the doc. */
const STATED_REASONS: Record<string, Partial<Record<StarNumber, string>>> = {
  "16 Nov": { 2: "DXY swept the London high, but the M15 close back inside came at 12:45, after the 12:36 limit." },
};

export function gradesFor(trade: FixtureTrade): StarGrade[] | null {
  if (!trade.reviewed) return null;
  return RUBRIC_STARS.map(({ star }) => ({
    star,
    passed: !trade.failedStars.includes(star),
    reason: STATED_REASONS[trade.day]?.[star],
  }));
}

/**
 * Heat-map cells for 2–19 Nov. The Progress Tracker's daily scores are not in fixtures.md,
 * so the lab shows journaled days (which the doc does give) as full cells. Placeholder.
 */
export function journalHeatMap(): HeatMapCell[] {
  const journaled = new Set([...FIXTURE_TRADES.map(dayOfMonth), ...JOURNALED_NO_TRADE_DAYS]);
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

const tagsOf = (id: string) => TAXONOMY.find((c) => c.id === id)?.tags.map((t) => t.value) ?? [];

/** Categories from design-direction §2.2. Options come from the taxonomy where one exists. */
export const FILTER_CATEGORIES: readonly FilterCategory[] = [
  {
    id: "general",
    label: "General",
    groups: [
      { label: "Symbol", options: ["EUR/USD", "USD/CAD"] },
      { label: "Side", options: ["Long", "Short"] },
      { label: "Status", options: ["Reviewed", "Unreviewed"] },
      { label: "Model", options: tagsOf("model") },
      { label: "Flags", options: ["Rule break", "Automatic fail"] },
    ],
  },
  {
    id: "tags",
    label: "Tags",
    groups: ["trend", "setups", "poi", "premiumDiscount", "news", "mistakes"].map((id) => ({
      label: TAXONOMY.find((c) => c.id === id)?.label ?? id,
      options: tagsOf(id),
    })),
  },
  {
    id: "day-time",
    label: "Day & Time",
    groups: [
      { label: "Weekday", options: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] },
      { label: "Session", options: tagsOf("session") },
      { label: "Execution window", options: tagsOf("executionWindow") },
    ],
  },
  { id: "strategy", label: "Strategy", groups: [{ label: "Strategy", options: ["Core Playbook"] }] },
];
