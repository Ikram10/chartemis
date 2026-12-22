import { CALENDAR_PARSERS, TRADING_TEMPLATE_LONDON_NY as T, type CalendarSourceId } from "@chartemis/core";
import { BEA_ICS, BLS_ICS_SYNTHETIC, BOC_ICS, CENSUS_HTML, ECB_HTML, FED_JSON, STATCAN_HTML } from "@chartemis/core/calendar/samples";
import { describe, expect, it } from "vitest";
import { dayBounds, nextNewsToday, releaseName, splitWeek, todayNewsLines, tradingWeek, weekCalendar } from "./events";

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

  it("7–11 Dec 2026 on the samples: rows by day, one name each; FOMC's two releases share a row", () => {
    const week = weekCalendar(ALL, T, new Date("2026-12-09T08:00:00Z"));
    expect(week.days.map((d) => [d.label, d.today, d.rows.map((r) => [r.name, r.currency, r.times.join(","), r.restriction.kind])])).toEqual([
      ["Wed 9 Dec", true, [["BoC rate decision", "CAD", "14:45", "warning"], ["FOMC", "USD", "19:00,19:30", "session-blocked"]]],
      ["Thu 10 Dec", false, [["CPI", "USD", "13:30", "session-blocked"]]],
    ]);
    expect(week.days[0]!.rows[1]!.details).toEqual(["FOMC statement and federal funds rate decision", "FOMC press conference"]);
    // Census's Quarterly Services (10 Dec) and Business Formation (11 Dec) have no rule.
    expect(week.unruled).toBe(2);
  });

  it("an ECB decision carries its usual time; Retail Sales keeps its own window", () => {
    const week = weekCalendar(ALL, T, new Date("2026-12-14T08:00:00Z"));
    const rows = week.days.flatMap((d) => d.rows);
    const ecb = rows.find((r) => r.currency === "EUR")!;
    expect([ecb.name, ecb.times, ecb.usualTime]).toEqual(["ECB rate decision", ["13:15"], true]);
    expect(rows.find((r) => r.name === "Retail Sales")!.restriction).toMatchObject({ kind: "no-entries", from: "13:15", to: "13:45", cancelPendingAt: "13:15" });
  });
});

describe("splitWeek (Today first, the days before it folded away)", () => {
  const at = (iso: string) => splitWeek(weekCalendar(ALL, T, new Date(iso)));
  it("today leads and later days follow", () => {
    const s = at("2026-12-09T08:00:00Z");
    expect([s.earlier.length, s.today?.label, s.today?.rows.length, s.later.map((d) => d.label)]).toEqual([0, "Wed 9 Dec", 2, ["Thu 10 Dec"]]);
  });
  it("a day with none of your releases still shows as today, and the days before it are earlier", () => {
    const s = at("2026-12-11T08:00:00Z");
    expect([s.earlier.map((d) => d.label), s.today, s.later]).toEqual([["Wed 9 Dec", "Thu 10 Dec"], { date: "2026-12-11", label: "Fri 11 Dec", today: true, rows: [] }, []]);
  });
  it("at the weekend the coming week has no today", () => {
    const s = at("2026-12-05T08:00:00Z");
    expect([s.earlier, s.today, s.later.length]).toEqual([[], null, 2]);
  });
  it("today follows your zone, not UTC", () => {
    const week = weekCalendar(ALL, { ...T, timeZone: "America/New_York" }, new Date("2026-12-10T03:00:00Z"));
    expect(splitWeek(week).today?.date).toBe("2026-12-09");
  });
});

describe("the Today card's news lines", () => {
  it("lists today's rows with what the rules say, the cancel and close time included (Q38)", () => {
    const week = weekCalendar(ALL, T, new Date("2026-12-09T08:00:00Z"));
    expect(todayNewsLines(week, T.sessions).map((l) => [l.times, l.name, l.text, l.tone])).toEqual([
      ["14:45", "BoC rate decision", "Not a rule", "warning"],
      ["19:00, 19:30", "FOMC", expect.stringMatching(/^No trading the .+ session · cancel limits and close open positions by \d\d:\d\d$/), "rule"],
    ]);
  });

  it("picks the next upcoming release today based on wall-clock time", () => {
    const week = weekCalendar(ALL, T, new Date("2026-12-09T08:00:00Z"));
    const lines = todayNewsLines(week, T.sessions);
    expect(nextNewsToday(lines, { hour: 10, minute: 0 })?.name).toBe("BoC rate decision");
    expect(nextNewsToday(lines, { hour: 15, minute: 0 })?.name).toBe("FOMC");
    expect(nextNewsToday(lines, { hour: 19, minute: 15 })?.name).toBe("FOMC");
    expect(nextNewsToday(lines, { hour: 20, minute: 0 })).toBeNull();
    expect(nextNewsToday([], { hour: 10, minute: 0 })).toBeNull();
  });
});

describe("release names", () => {
  it("a warning's group becomes the release it is", () => {
    const w = (reason: string) => ({ kind: "warning" as const, reason });
    expect(releaseName(w("Euro-area or Canadian CPI"), "CAD", [])).toBe("Canadian CPI");
    expect(releaseName(w("Euro-area or Canadian jobs"), "EUR", [])).toBe("Euro-area jobs");
    expect(releaseName(w("FOMC minutes or Fed speech"), "USD", ["FOMC minutes"])).toBe("FOMC minutes");
    expect(releaseName(w("FOMC minutes or Fed speech"), "USD", ["Fed testimony: Vice Chair"])).toBe("Fed testimony");
    expect(releaseName(w("FOMC minutes or Fed speech"), "USD", ["Fed speech: Governor"])).toBe("Fed speech");
  });
});
