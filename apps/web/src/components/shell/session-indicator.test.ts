import { describe, expect, it } from "vitest";
import { sessionPhase } from "./session-indicator";

describe("session indicator", () => {
  it("at 10:48 UK on 19 Nov it is the London Lull, a gibbous moon, New York in 1h 12m", () => {
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 10, minute: 48 })).toEqual({
      label: "London Lull",
      phase: "gibbous",
      next: "New York opens in 1h 12m",
    });
  });

  it("after New York opens there is no countdown", () => {
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 13, minute: 0 })).toMatchObject({ phase: "full", next: null });
  });
});
