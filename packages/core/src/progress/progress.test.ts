import { describe, expect, it } from "vitest";
import { followRate, journalBy, maxLossPerDay, maxLossPerTrade, playbookMatch, scoreDay, stopLossMatch, streaks, tradeWithinMaxLoss } from "./progress";

describe("Progress Tracker rules (Ikram, 21 Nov 2026)", () => {
  it("journal by 07:00: 07:00 meets, 07:12 misses, no time is not recorded", () => {
    expect(journalBy("07:00")).toBe("met");
    expect(journalBy("07:12")).toBe("missed");
    expect(journalBy(null)).toBe("not-recorded");
  });

  it("playbook and stop-loss match need every trade; no trade is not applicable", () => {
    expect(playbookMatch([{ model: "slq" }, { model: null }])).toBe("missed");
    expect(playbookMatch([])).toBe("not-applicable");
    expect(stopLossMatch([{ direction: "long", entry: 1.1, stop: 1.099 }])).toBe("met");
    expect(stopLossMatch([{ direction: "long", entry: 1.1, stop: 1.1 }])).toBe("missed");
    expect(stopLossMatch([{ direction: "short", entry: 1.1, stop: null }])).toBe("missed");
  });

  it("max loss per trade: a loss exactly at risk + costs passes; a cent more fails; no stop fails", () => {
    expect(tradeWithinMaxLoss({ net: -1050, risk: 1000, commission: 50, swap: 0 })).toBe(true);
    expect(tradeWithinMaxLoss({ net: -1050.01, risk: 1000, commission: 50, swap: 0 })).toBe(false);
    expect(tradeWithinMaxLoss({ net: -10, risk: null, commission: 5, swap: 0 })).toBe(false);
    expect(maxLossPerTrade([])).toBe("not-applicable");
    expect(() => tradeWithinMaxLoss({ net: -10, risk: 100, commission: -5, swap: 0 })).toThrow(RangeError);
  });

  it("max loss per day: −2.00% passes, −2.01% fails, open until the day closes", () => {
    expect(maxLossPerDay(-2, true)).toBe("met");
    expect(maxLossPerDay(-2.01, true)).toBe("missed");
    expect(maxLossPerDay(-3, false)).toBe("open");
    expect(maxLossPerDay(null, true)).toBe("not-applicable");
    expect(maxLossPerDay(null, false)).toBe("open");
  });

  it("scores decided rules only; perfect needs every decided rule met", () => {
    expect(scoreDay(["missed", "met", "met", "met", "open"])).toEqual({ met: 3, missed: 1, open: 1, decided: 4, score: 0.75, perfect: false });
    expect(scoreDay(["not-recorded", "not-applicable"]).perfect).toBeNull();
  });

  it("streak skips days with nothing decided and breaks on an imperfect day", () => {
    expect(streaks([true, null, true, false, true, true])).toEqual({ current: 2, best: 2 });
    expect(streaks([true, true, true, null])).toEqual({ current: 3, best: 3 });
    expect(followRate(["met", "not-recorded", "missed"])).toEqual({ met: 1, decided: 2, rate: 0.5 });
  });
});
