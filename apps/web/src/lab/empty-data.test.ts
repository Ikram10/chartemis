import { describe, expect, it } from "vitest";
import { EMPTY_TODAY, emptyScore, emptyStreak, NEW_ACCOUNT, NEW_TRADES } from "./empty-data";

describe("brand-new account (empty states, Ikram 21 Nov 2026)", () => {
  it("has an account and no trades", () => {
    expect(NEW_ACCOUNT.startDate).toBe("2026-11-23");
    expect(NEW_TRADES).toHaveLength(0);
  });

  it("today's rules are open or not applicable, never missed or met, at 06:45", () => {
    expect(EMPTY_TODAY.map((r) => r.outcome)).toEqual(["open", "not-applicable", "not-applicable", "not-applicable", "open", "open"]);
  });

  it("nothing is decided, so there is no score and the streak is 0", () => {
    expect(emptyScore()).toMatchObject({ decided: 0, score: null, perfect: null, open: 3 });
    expect(emptyStreak()).toEqual({ current: 0, best: 0 });
  });
});
