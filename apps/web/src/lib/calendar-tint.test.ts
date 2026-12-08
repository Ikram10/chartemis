import { describe, expect, it } from "vitest";
import { CALENDAR_TINT, calendarTint } from "./calendar-tint";

describe("calendarTint", () => {
  it("gives the month's biggest day the full tint, whatever its sign", () => {
    expect(calendarTint(2.5, 2.5)).toBeCloseTo(CALENDAR_TINT.max);
    expect(calendarTint(-2.5, 2.5)).toBeCloseTo(CALENDAR_TINT.max);
  });
  it("scales smaller days and never drops under the floor", () => {
    expect(calendarTint(1.25, 2.5)).toBeCloseTo((CALENDAR_TINT.min + CALENDAR_TINT.max) / 2);
    expect(calendarTint(0.01, 2.5)).toBeGreaterThanOrEqual(CALENDAR_TINT.min);
  });
  it("falls back to the floor with nothing to compare against", () => {
    expect(calendarTint(1, 0)).toBe(CALENDAR_TINT.min);
    expect(calendarTint(Number.NaN, 2)).toBe(CALENDAR_TINT.min);
  });
});
