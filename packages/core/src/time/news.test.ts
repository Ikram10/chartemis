import { describe, expect, it } from "vitest";
import { isInsideNoEntryWindow, newsRestriction, ukInstant } from "./news";

const fri = (time: string) => ({ date: "2026-11-20", time });

describe("newsRestriction (risk_management.md §4)", () => {
  it("Retail Sales at 13:30: no new entries 13:15–13:45, cancel pending at 13:15 (the doc's example)", () => {
    expect(newsRestriction("Retail Sales m/m", fri("13:30"))).toMatchObject({
      kind: "no-entries",
      matched: "Retail Sales",
      from: "13:15",
      to: "13:45",
      cancelPendingAt: "13:15",
    });
  });

  it("Core PCE gets the same 15-minute window", () => {
    expect(newsRestriction("Core PCE Price Index m/m", fri("13:30"))).toMatchObject({ kind: "no-entries", matched: "Core PCE", from: "13:15", to: "13:45" });
  });

  it.each([
    ["CPI y/y", "CPI", "13:30", "newYork"],
    ["Core CPI m/m", "CPI", "13:30", "newYork"],
    ["NFP", "NFP", "13:30", "newYork"],
    ["FOMC Statement", "FOMC", "19:00", null],
    ["CPI y/y", "CPI", "08:00", "london"],
  ])("%s at %s blocks the session it falls in", (name, matched, time, session) => {
    const r = newsRestriction(name, fri(time));
    expect(r).toMatchObject({ kind: "session-blocked", matched });
    expect(r.kind === "session-blocked" ? (r.session?.id ?? null) : "x").toBe(session);
  });

  it("an event the rules do not name has no restriction, whatever its impact", () => {
    expect(newsRestriction("Building Permits", fri("13:30"))).toEqual({ kind: "none" });
    expect(newsRestriction("Prelim UoM Consumer Sentiment", fri("15:00"))).toEqual({ kind: "none" });
  });

  it("matches whole words only (PCE alone is not Core PCE; 'CPIX' is not CPI)", () => {
    expect(newsRestriction("PCE Price Index", fri("13:30"))).toEqual({ kind: "none" });
    expect(newsRestriction("CPIX", fri("13:30"))).toEqual({ kind: "none" });
  });

  it("KNOWN GAP (handoff Q31): spelled-out names are not matched until Ikram approves a name list", () => {
    expect(newsRestriction("Non-Farm Employment Change", fri("13:30"))).toEqual({ kind: "none" });
    expect(newsRestriction("Federal Funds Rate", fri("19:00"))).toEqual({ kind: "none" });
  });

  it("window bounds are inclusive, on the release's own date", () => {
    const r = newsRestriction("Retail Sales", fri("13:30"));
    expect(isInsideNoEntryWindow(r, ukInstant(fri("13:15")))).toBe(true);
    expect(isInsideNoEntryWindow(r, ukInstant(fri("13:45")))).toBe(true);
    expect(isInsideNoEntryWindow(r, ukInstant(fri("13:14")))).toBe(false);
    expect(isInsideNoEntryWindow(r, ukInstant(fri("13:46")))).toBe(false);
    expect(isInsideNoEntryWindow(r, ukInstant({ date: "2026-11-19", time: "13:20" }))).toBe(false);
  });

  it("a window across midnight covers both sides of it", () => {
    const r = newsRestriction("Retail Sales", { date: "2026-11-20", time: "00:05" });
    expect(r).toMatchObject({ from: "23:50", to: "00:20" });
    expect(isInsideNoEntryWindow(r, ukInstant({ date: "2026-11-19", time: "23:55" }))).toBe(true);
    expect(isInsideNoEntryWindow(r, ukInstant({ date: "2026-11-20", time: "00:10" }))).toBe(true);
    expect(isInsideNoEntryWindow(r, ukInstant({ date: "2026-11-20", time: "00:21" }))).toBe(false);
  });

  it("rejects a date or time in another format", () => {
    expect(() => newsRestriction("Retail Sales", fri("1:30pm"))).toThrow();
    expect(() => newsRestriction("Retail Sales", fri("24:00"))).toThrow();
    expect(() => newsRestriction("Retail Sales", { date: "20 Nov", time: "13:30" })).toThrow();
  });
});
