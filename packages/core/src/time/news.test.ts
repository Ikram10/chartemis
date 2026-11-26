import { TRADING_TEMPLATE_LONDON_NY as T } from "../templates/trading";
import { describe, expect, it } from "vitest";
import { groupReleases, isInsideNoEntryWindow, newsRestriction, ukInstant, type CalendarItem } from "./news";

const item = (name: string, time: string, currency = "USD", date = "2026-11-20"): CalendarItem => ({ name, time, currency, date });
/** One release from line items sharing a time. */
const one = (...items: CalendarItem[]) => {
  const releases = groupReleases(items, T);
  expect(releases).toHaveLength(1);
  return newsRestriction(releases[0]!, T);
};

describe("news rules (risk_management.md §4, Ikram 18 Nov 2026)", () => {
  it("line items at the same time are one release; a different time is another", () => {
    const releases = groupReleases([item("CPI m/m", "13:30"), item("Core CPI m/m", "13:30"), item("CPI y/y", "13:30"), item("Retail Sales m/m", "15:00")], T);
    expect(releases.map((r) => [r.time, r.items.length])).toEqual([
      ["13:30", 3],
      ["15:00", 1],
    ]);
  });

  it("Retail Sales at 13:30: no new entries 13:15–13:45, cancel pending at 13:15 (the doc's example)", () => {
    expect(one(item("Retail Sales m/m", "13:30"))).toMatchObject({ kind: "no-entries", matched: "Retail Sales", from: "13:15", to: "13:45", cancelPendingAt: "13:15" });
  });

  it.each(["Core Retail Sales m/m", "Retail Sales ex Autos", "Retail Control"])("%s counts as Retail Sales (core variants)", (name) => {
    expect(one(item(name, "13:30"))).toMatchObject({ kind: "no-entries", matched: "Retail Sales" });
  });

  it.each(["Core PCE Price Index m/m", "PCE Price Index m/m", "Core Personal Consumption Expenditures"])("%s counts as Core PCE (headline included)", (name) => {
    expect(one(item(name, "13:30"))).toMatchObject({ kind: "no-entries", matched: "Core PCE", from: "13:15", to: "13:45" });
  });

  it("the ±15 min window is time-based wherever the release falls (an 11:00 release in the Lull)", () => {
    expect(one(item("Retail Sales m/m", "11:00"))).toMatchObject({ kind: "no-entries", from: "10:45", to: "11:15" });
  });

  it.each([
    ["CPI m/m", "CPI"],
    ["Core CPI m/m", "CPI"],
    ["Non-Farm Employment Change", "NFP"],
    ["Nonfarm Payrolls", "NFP"],
    ["NFP", "NFP"],
    ["Federal Funds Rate", "FOMC"],
    ["FOMC Statement", "FOMC"],
    ["FOMC Press Conference", "FOMC"],
  ])("%s blocks the session (%s)", (name, matched) => {
    expect(one(item(name, "13:30"))).toMatchObject({ kind: "session-blocked", matched, session: "newYork", closeOpenPositions: true });
  });

  it("the payrolls release grouped with its same-time line items is one NFP event", () => {
    expect(one(item("Unemployment Rate", "13:30"), item("Average Hourly Earnings m/m", "13:30"), item("Non-Farm Employment Change", "13:30"))).toMatchObject({
      kind: "session-blocked",
      matched: "NFP",
    });
  });

  it("which session a block falls on: London in London; New York in New York, the Lull or after the close", () => {
    const sessionOf = (time: string) => {
      const r = one(item("CPI m/m", time));
      return r.kind === "session-blocked" ? r.session : "x";
    };
    expect(sessionOf("08:00")).toBe("london");
    expect(sessionOf("13:30")).toBe("newYork");
    expect(sessionOf("11:00")).toBe("newYork");
    expect(sessionOf("19:00")).toBe("newYork");
    // Before London opens the rules are silent (handoff Q37).
    expect(sessionOf("06:00")).toBeNull();
  });

  it("pending limits are cancelled 15 min before, or at the blocked session's start if earlier", () => {
    const cancel = (time: string) => {
      const r = one(item("CPI m/m", time));
      return r.kind === "session-blocked" ? r.cancelPendingAt : "x";
    };
    expect(cancel("13:30")).toBe("12:00"); // New York opens 12:00, earlier than 13:15
    expect(cancel("19:00")).toBe("12:00"); // after the close: the same day's New York session
    expect(cancel("12:10")).toBe("11:55"); // 15 min before is earlier than the 12:00 start
    expect(cancel("07:00")).toBe("06:45");
  });

  it.each(["ADP Non-Farm Employment Change", "ADP Nonfarm Employment Change"])("%s is not NFP (ADP is a separate release)", (name) => {
    expect(one(item(name, "13:15"))).toEqual({ kind: "none" });
  });

  it.each(["Non Farm Payrolls", "Consumer Price Index m/m"])("%s is caught under its other spelling", (name) => {
    expect(one(item(name, "13:30"))).toMatchObject({ kind: "session-blocked" });
  });

  it("GDP's quarterly PCE line items are not the monthly PCE release", () => {
    expect(one(item("Core PCE Prices q/q", "13:30"), item("Advance GDP q/q", "13:30"))).toEqual({ kind: "none" });
    expect(one(item("Core PCE Price Index QoQ", "13:30"))).toEqual({ kind: "none" });
  });

  it("the Cleveland Fed median CPI is not CPI (handoff Q42)", () => {
    expect(one(item("Cleveland CPI m/m", "15:00"))).toEqual({ kind: "none" });
  });

  it("after the close is decided on the release's own date, also late at night in a DST-mismatch week", () => {
    const r = one(item("FOMC Statement", "23:30", "USD", "2026-03-11"));
    expect(r).toMatchObject({ kind: "session-blocked", session: "newYork" });
  });

  it("in a DST-mismatch week the sessions move with New York (CPI at 12:30 UK cancels at the 11:00 New York start)", () => {
    expect(one(item("CPI m/m", "12:30", "USD", "2026-03-11"))).toMatchObject({ session: "newYork", cancelPendingAt: "11:00" });
  });

  it("FOMC minutes and Fed speeches are warnings, not rules", () => {
    expect(one(item("FOMC Meeting Minutes", "19:00"))).toEqual({ kind: "warning", reason: "FOMC minutes or Fed speech" });
    expect(one(item("Fed Chair Powell Speaks", "15:30"))).toEqual({ kind: "warning", reason: "FOMC minutes or Fed speech" });
    expect(one(item("Powell Speaks", "15:30"))).toEqual({ kind: "warning", reason: "FOMC minutes or Fed speech" });
  });

  it("ECB / BoC decisions and euro-area / Canadian CPI and jobs are warnings; other non-US releases are nothing", () => {
    expect(one(item("Main Refinancing Rate", "13:15", "EUR"))).toMatchObject({ kind: "warning", reason: "ECB or BoC rate decision" });
    expect(one(item("Overnight Rate", "14:45", "CAD"))).toMatchObject({ kind: "warning", reason: "ECB or BoC rate decision" });
    expect(one(item("CPI m/m", "13:30", "CAD"))).toMatchObject({ kind: "warning", reason: "Euro-area or Canadian CPI" });
    expect(one(item("German Prelim CPI m/m", "13:00", "EUR"))).toMatchObject({ kind: "warning", reason: "Euro-area or Canadian CPI" });
    expect(one(item("Employment Change", "13:30", "CAD"))).toMatchObject({ kind: "warning", reason: "Euro-area or Canadian jobs" });
    expect(one(item("Retail Sales m/m", "13:30", "CAD"))).toEqual({ kind: "none" });
    expect(one(item("CPI y/y", "00:30", "AUD"))).toEqual({ kind: "none" });
  });

  it("an event the rules do not name has no restriction, whatever its impact", () => {
    expect(one(item("Building Permits", "13:30"))).toEqual({ kind: "none" });
    expect(one(item("Prelim UoM Consumer Sentiment", "15:00"))).toEqual({ kind: "none" });
    expect(one(item("CPIX", "13:30"))).toEqual({ kind: "none" });
  });

  it("window bounds are inclusive, on the release's own date, and cross midnight", () => {
    const r = one(item("Retail Sales", "13:30"));
    const at = (date: string, time: string) => ukInstant({ date, time });
    expect(isInsideNoEntryWindow(r, at("2026-11-20", "13:15"))).toBe(true);
    expect(isInsideNoEntryWindow(r, at("2026-11-20", "13:45"))).toBe(true);
    expect(isInsideNoEntryWindow(r, at("2026-11-20", "13:46"))).toBe(false);
    expect(isInsideNoEntryWindow(r, at("2026-11-19", "13:20"))).toBe(false);
    const late = one(item("Retail Sales", "00:05"));
    expect(late).toMatchObject({ from: "23:50", to: "00:20" });
    expect(isInsideNoEntryWindow(late, at("2026-11-19", "23:55"))).toBe(true);
  });

  it("rejects a date or time in another format", () => {
    expect(() => groupReleases([item("Retail Sales", "1:30pm")], T)).toThrow();
    expect(() => groupReleases([item("Retail Sales", "13:30", "USD", "20 Nov")], T)).toThrow();
  });
});
