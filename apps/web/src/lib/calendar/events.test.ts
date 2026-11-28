import { CALENDAR_PARSERS, TRADING_TEMPLATE_LONDON_NY as T, type CalendarSourceId } from "@chartemis/core";
import { BEA_ICS, BLS_ICS_SYNTHETIC, BOC_ICS, CENSUS_HTML, ECB_HTML, FED_JSON, STATCAN_HTML } from "@chartemis/core/calendar/samples";
import { describe, expect, it } from "vitest";
import { dayBounds, tradingWeek, weekCalendar } from "./events";

const SAMPLES: [CalendarSourceId, string][] = [
  ["bls", BLS_ICS_SYNTHETIC],
  ["bea", BEA_ICS],
  ["census", CENSUS_HTML],
  ["fed", FED_JSON],
  ["boc", BOC_ICS],
  ["ecb", ECB_HTML],
  ["statcan", STATCAN_HTML],
];
const ALL = SAMPLES.flatMap(([id, text]) => CALENDAR_PARSERS[id](text).events);

describe("the week's calendar under your news rules", () => {
  it("the week is Mon–Fri; a weekend shows the coming week", () => {
    expect(tradingWeek("2026-12-09")).toEqual({ from: "2026-12-07", to: "2026-12-11" });
    expect(tradingWeek("2026-12-07")).toEqual({ from: "2026-12-07", to: "2026-12-11" });
    expect(tradingWeek("2026-12-05")).toEqual({ from: "2026-12-07", to: "2026-12-11" });
    expect(tradingWeek("2026-12-06")).toEqual({ from: "2026-12-07", to: "2026-12-11" });
  });

  it("the week's bounds follow the zone (London midnight)", () => {
    const { start, end } = dayBounds("2026-12-07", "2026-12-11", "Europe/London");
    expect([start.toISOString(), end.toISOString()]).toEqual(["2026-12-07T00:00:00.000Z", "2026-12-12T00:00:00.000Z"]);
  });

  it("7–11 Dec 2026 on the samples: FOMC and CPI block, the BoC warns; releases with no rule are counted", () => {
    const week = weekCalendar(ALL, T, new Date("2026-12-09T08:00:00Z"));
    expect(week.events.map((e) => [e.dayLabel, e.time, e.currency, e.restriction.kind, e.today])).toEqual([
      ["Wed 9 Dec", "14:45", "CAD", "warning", true],
      ["Wed 9 Dec", "19:00", "USD", "session-blocked", true],
      ["Wed 9 Dec", "19:30", "USD", "session-blocked", true],
      ["Thu 10 Dec", "13:30", "USD", "session-blocked", false],
    ]);
    // Census's Quarterly Services (10 Dec) and Business Formation (11 Dec) have no rule.
    expect(week.unruled).toBe(2);
  });

  it("an ECB decision carries its usual time", () => {
    const week = weekCalendar(ALL, T, new Date("2026-12-14T08:00:00Z"));
    const ecb = week.events.find((e) => e.currency === "EUR")!;
    expect([ecb.dayLabel, ecb.time, ecb.usualTime]).toEqual(["Thu 17 Dec", "13:15", true]);
    const retail = week.events.find((e) => e.names.some((n) => n.startsWith("Retail Sales")))!;
    expect(retail.restriction).toMatchObject({ kind: "no-entries", from: "13:15", to: "13:45", cancelPendingAt: "13:15" });
  });
});

describe("the Today card's news lines", () => {
  it("lists today's releases with what the rules say, in time order", async () => {
    const { todayNewsLines } = await import("./events");
    const week = weekCalendar(ALL, T, new Date("2026-12-09T08:00:00Z"));
    expect(todayNewsLines(week, T.sessions).map((l) => [l.time, l.release, l.text, l.tone])).toEqual([
      ["14:45", "ECB or BoC rate decision", "Not a rule", "warning"],
      ["19:00", "FOMC", expect.stringMatching(/^No trading the .+ session/), "rule"],
      ["19:30", "FOMC", expect.stringMatching(/^No trading the .+ session/), "rule"],
    ]);
  });
});
