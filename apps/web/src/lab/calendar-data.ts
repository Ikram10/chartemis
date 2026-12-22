import { CALENDAR_PARSERS, type CalendarSourceId } from "@chartemis/core";
import { BEA_ICS, BLS_ICS_SYNTHETIC, BOC_ICS, CENSUS_HTML, ECB_HTML, FED_JSON, STATCAN_HTML } from "@chartemis/core/calendar/samples";
import { todayNewsLines, weekCalendar } from "@/lib/calendar/events";
import { LAB_SETTINGS } from "./trading-settings";

/**
 * Lab only: the official schedules as fetched on 28 Nov 2026 (BLS synthetic), through the London/NY
 * FX news rules. Shown on the week of 7 Dec 2026, which has an FOMC decision, CPI and a BoC decision,
 * as if today were Wed 9 Dec (so the Today heading is captured).
 */
const SAMPLES: readonly [CalendarSourceId, string][] = [
  ["bls", BLS_ICS_SYNTHETIC],
  ["bea", BEA_ICS],
  ["census", CENSUS_HTML],
  ["fed", FED_JSON],
  ["boc", BOC_ICS],
  ["ecb", ECB_HTML],
  ["statcan", STATCAN_HTML],
];

export const LAB_CALENDAR_EVENTS = SAMPLES.flatMap(([id, text]) => CALENDAR_PARSERS[id](text).events);
export const LAB_WEEK = weekCalendar(LAB_CALENDAR_EVENTS, LAB_SETTINGS, new Date("2026-12-09T10:00:00Z"));
/** The same week read on Fri 11 Dec: nothing left today, and two days behind it. */
export const LAB_WEEK_FRIDAY = weekCalendar(LAB_CALENDAR_EVENTS, LAB_SETTINGS, new Date("2026-12-11T10:00:00Z"));
export const LAB_WEEK_NOTE = "Sample week built from real schedules fetched 28 Nov, shown as if today were Wed 9 Dec.";

/** Wed 9 Dec 2026, 10:00 UK: the Dashboard's Today card on a day with an FOMC and a BoC decision. */
export const LAB_NEWS_NOW = { year: 2026, month: 12, day: 9, hour: 10, minute: 0 } as const;
export const LAB_NEWS_LINES = todayNewsLines(weekCalendar(LAB_CALENDAR_EVENTS, LAB_SETTINGS, new Date("2026-12-09T10:00:00Z")), LAB_SETTINGS.sessions);
