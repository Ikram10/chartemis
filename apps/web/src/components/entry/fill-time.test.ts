import { describe, expect, it } from "vitest";
import { composeTime, nextDate, normaliseClock, splitTime } from "./fill-time";

describe("fill times", () => {
  it("reads a typed clock", () => {
    expect(normaliseClock("8:42")).toBe("08:42");
    expect(normaliseClock("08:42:05")).toBe("08:42:05");
    expect(normaliseClock("0842")).toBe("08:42");
    expect(normaliseClock("24:00")).toBeNull();
    expect(normaliseClock("8.42")).toBeNull();
    expect(normaliseClock("")).toBeNull();
  });

  it("composes the wall time, with next day across a month end", () => {
    expect(composeTime("2026-11-19", "8:42", false)).toBe("2026-11-19T08:42");
    expect(composeTime("2026-11-30", "00:15", true)).toBe("2026-12-01T00:15");
    expect(nextDate("2026-12-31")).toBe("2027-01-01");
    expect(composeTime("", "08:42", false)).toBe("");
    expect(composeTime("2026-11-19", "8", false)).toBe("");
  });

  it("splits a stored time", () => {
    expect(splitTime("2026-11-19T08:42:00")).toEqual({ date: "2026-11-19", clock: "08:42:00" });
    expect(splitTime("")).toEqual({ date: "", clock: "" });
  });
});
