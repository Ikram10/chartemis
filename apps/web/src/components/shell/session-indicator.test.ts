import { describe, expect, it } from "vitest";
import { TRADING_TEMPLATE_LONDON_NY as T } from "@chartemis/core";
import { sessionPhase } from "./session-indicator";

describe("session indicator", () => {
  it("at 10:48 UK on 19 Nov it is the London Lull, a gibbous moon, New York in 1h 12m", () => {
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 10, minute: 48 }, T)).toEqual({
      label: "London Lull",
      phase: "gibbous",
      next: "New York opens in 1h 12m",
    });
  });

  it("after New York opens there is no countdown", () => {
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 13, minute: 0 }, T)).toMatchObject({ phase: "full", next: null });
  });

  it("works for any user's sessions: no New York session needed, and the zone is theirs", () => {
    const tokyo = { timeZone: "Asia/Tokyo", anchorZone: null, sessions: [{ id: "t", label: "Tokyo", start: 540, end: 900, entriesAllowed: true }] };
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 8, minute: 30 }, tokyo)).toEqual({ label: "No session", phase: "new", next: "Tokyo opens in 0h 30m" });
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 10, minute: 0 }, tokyo)).toMatchObject({ label: "Tokyo", next: null });
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 10, minute: 0 }, { ...tokyo, sessions: [] })).toEqual({ label: "No session", phase: "new", next: null });
  });

  it("before London, the next open is London", () => {
    expect(sessionPhase({ year: 2026, month: 11, day: 19, hour: 6, minute: 0 }, T)).toMatchObject({ label: "Frankfurt", next: "London opens in 1h 00m" });
  });
});
