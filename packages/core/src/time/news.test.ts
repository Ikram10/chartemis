import { describe, expect, it } from "vitest";
import { isInsideNoEntryWindow, newsRestriction } from "./news";

describe("newsRestriction (risk_management.md §4)", () => {
  it("Retail Sales at 13:30: no new entries 13:15–13:45, cancel pending at 13:15 (the doc's example)", () => {
    expect(newsRestriction("Retail Sales MoM", "13:30")).toEqual({
      kind: "no-entries",
      matched: "Retail Sales",
      from: "13:15",
      to: "13:45",
      cancelPendingAt: "13:15",
    });
  });

  it("Core PCE gets the same 15-minute window", () => {
    expect(newsRestriction("Core PCE Price Index MoM", "13:30")).toMatchObject({ kind: "no-entries", matched: "Core PCE", from: "13:15", to: "13:45" });
  });

  it.each([
    ["CPI y/y", "CPI"],
    ["Core CPI m/m", "CPI"],
    ["Non-Farm Employment Change (NFP)", "NFP"],
    ["FOMC Statement", "FOMC"],
  ])("%s blocks the session", (name, matched) => {
    expect(newsRestriction(name, "13:30")).toEqual({ kind: "session-blocked", matched });
  });

  it("an event the rules do not name has no restriction, whatever its impact", () => {
    expect(newsRestriction("Building Permits", "13:30")).toEqual({ kind: "none" });
    expect(newsRestriction("Prelim UoM Consumer Sentiment", "15:00")).toEqual({ kind: "none" });
  });

  it("matches whole words only (PCE alone is not Core PCE; 'CPIX' is not CPI)", () => {
    expect(newsRestriction("PCE Price Index", "13:30")).toEqual({ kind: "none" });
    expect(newsRestriction("CPIX", "13:30")).toEqual({ kind: "none" });
  });

  it("window bounds are inclusive and wrap past midnight", () => {
    const r = newsRestriction("Retail Sales", "13:30");
    expect(isInsideNoEntryWindow(r, "13:15")).toBe(true);
    expect(isInsideNoEntryWindow(r, "13:45")).toBe(true);
    expect(isInsideNoEntryWindow(r, "13:14")).toBe(false);
    expect(isInsideNoEntryWindow(r, "13:46")).toBe(false);
    expect(newsRestriction("Retail Sales", "00:05")).toMatchObject({ from: "23:50", to: "00:20" });
  });

  it("rejects a time that is not HH:MM", () => {
    expect(() => newsRestriction("Retail Sales", "1:30pm")).toThrow();
    expect(() => newsRestriction("Retail Sales", "24:00")).toThrow();
  });
});
