import { TRADING_TEMPLATE_LONDON_NY as T } from "../templates/trading";
import { describe, expect, it } from "vitest";
import { disciplineDay, disciplineMark, disciplineStreak, followRate, journalBy, maxLossPerDay, maxLossPerTrade, playbookMatch, riskCapPct, scoreDay, stopLossMatch, streaks, tradeWithinMaxLoss, type DisciplineDay } from "./progress";

describe("Progress Tracker rules (Ikram, 21 Nov 2026)", () => {
  it("journal by 07:00: 07:00 meets, 07:12 misses, no time is not recorded", () => {
    const j = (planFirstSavedAt: string | null, firstEntryAt: string | null, dayClosed: boolean, now?: string) => journalBy({ planFirstSavedAt, firstEntryAt, dayClosed, now, limit: "07:00" });
    // Q72 (Ikram, 22 Nov 2026), lenient.
    expect(j("07:00", "08:00", true)).toEqual({ outcome: "met", late: false, due: null });
    expect(j("07:12", "08:42", false, "10:48")).toEqual({ outcome: "met", late: true, due: null });
    expect(j("08:42", "08:42", true)).toMatchObject({ outcome: "met", late: true });
    expect(j("09:00", "08:42", true).outcome).toBe("missed");
    expect(j(null, "08:42", false, "10:48").outcome).toBe("missed");
    // A late plan with no trade yet waits; at the close with no trade it is a late pass.
    expect(j("09:30", null, false, "10:00")).toEqual({ outcome: "open", late: false, due: "before-first-entry" });
    // The boundary at the first entry is exact to the second.
    expect(j("08:42:50", "08:42:10", true).outcome).toBe("missed");
    expect(j("08:42:10", "08:42:10", true)).toMatchObject({ outcome: "met", late: true });
    expect(() => j(null, null, false)).toThrow(RangeError);
    expect(j("09:30", null, true)).toMatchObject({ outcome: "met", late: true });
    expect(j(null, null, true).outcome).toBe("not-applicable");
    expect(journalBy({ planFirstSavedAt: null, firstEntryAt: null, dayClosed: true, recorded: false, limit: "07:00" }).outcome).toBe("not-recorded");
    // Today with no plan and no entry yet: open, due by 07:00, then due before the first entry (never missed for lateness alone).
    expect(j(null, null, false, "06:45")).toEqual({ outcome: "open", late: false, due: "before-limit" });
    expect(j(null, null, false, "07:00").due).toBe("before-limit");
    expect(j(null, null, false, "07:01")).toEqual({ outcome: "open", late: false, due: "before-first-entry" });
  });

  it("playbook and stop-loss match need every trade; no trade is not applicable", () => {
    expect(playbookMatch([{ model: "slq" }, { model: null }])).toBe("missed");
    expect(playbookMatch([])).toBe("not-applicable");
    // Q113: a discretionary trade misses even when it names its model.
    expect(playbookMatch([{ model: "slq", discretionary: true }])).toBe("missed");
    expect(playbookMatch([{ model: "slq", discretionary: false }])).toBe("met");
    expect(stopLossMatch([{ direction: "long", entry: 1.1, stop: 1.099 }])).toBe("met");
    expect(stopLossMatch([{ direction: "long", entry: 1.1, stop: 1.1 }])).toBe("missed");
    expect(stopLossMatch([{ direction: "short", entry: 1.1, stop: null }])).toBe("missed");
  });

  const ok = { riskPct: 1, capPct: 1 };

  it("max loss per trade: a loss exactly at risk + costs passes; a cent more fails", () => {
    expect(tradeWithinMaxLoss({ net: -1050, risk: 1000, commission: 50, swap: 0, ...ok })).toBe(true);
    expect(tradeWithinMaxLoss({ net: -1050.01, risk: 1000, commission: 50, swap: 0, ...ok })).toBe(false);
    expect(maxLossPerTrade([])).toBe("not-applicable");
    expect(() => tradeWithinMaxLoss({ net: -10, risk: 100, commission: -5, swap: 0, ...ok })).toThrow(RangeError);
  });

  it("max loss per trade checks the risk cap (Q59): 3% risk fails even on a plain full stop", () => {
    expect(tradeWithinMaxLoss({ net: -3050, risk: 3000, commission: 50, swap: 0, riskPct: 3, capPct: 1 })).toBe(false);
    expect(tradeWithinMaxLoss({ net: 500, risk: 500, commission: 5, swap: 0, riskPct: 0.5, capPct: 0.5 })).toBe(true);
    expect(riskCapPct({ discretion: false, reducedRisk: false }, T.risk)).toBe(1);
    expect(riskCapPct({ discretion: true, reducedRisk: false }, T.risk)).toBe(0.5);
    expect(riskCapPct({ discretion: false, reducedRisk: true }, T.risk)).toBe(0.5);
  });

  it("a trade with no stop is not checked by max loss per trade (Q60); Stop-loss match misses it", () => {
    const noStop = { net: 200, risk: null, commission: 5, swap: 0, riskPct: null, capPct: 1 };
    expect(tradeWithinMaxLoss(noStop)).toBeNull();
    expect(() => tradeWithinMaxLoss({ net: -10, risk: 100, commission: 5, swap: 0, riskPct: null, capPct: 1 })).toThrow(RangeError);
    expect(maxLossPerTrade([noStop])).toBe("not-applicable");
    expect(maxLossPerTrade([noStop, { net: -1050, risk: 1000, commission: 50, swap: 0, ...ok }])).toBe("met");
  });

  it("max loss per day: −2.00% passes, −2.01% fails, open until the day closes", () => {
    expect(maxLossPerDay(-2, true, T.risk.dailyStopPct)).toBe("met");
    expect(maxLossPerDay(-2.01, true, T.risk.dailyStopPct)).toBe("missed");
    expect(maxLossPerDay(-3, false, T.risk.dailyStopPct)).toBe("open");
    expect(maxLossPerDay(null, true, T.risk.dailyStopPct)).toBe("not-applicable");
    expect(maxLossPerDay(null, false, T.risk.dailyStopPct)).toBe("open");
    // With no daily stop set, the rule doesn't apply.
    expect(maxLossPerDay(-9, true, null)).toBe("not-applicable");
  });

  it("scores decided rules only; perfect needs every decided rule met", () => {
    expect(scoreDay(["missed", "met", "met", "met", "open"])).toEqual({ met: 3, missed: 1, open: 1, decided: 4, score: 0.75, perfect: null });
    expect(scoreDay(["missed", "met", "met", "met", "met"]).perfect).toBe(false);
    expect(scoreDay(["not-recorded", "not-applicable"]).perfect).toBeNull();
    // Q62: an unfinished day (a rule still open) is not yet perfect or imperfect.
    expect(scoreDay(["met", "met", "open"]).perfect).toBeNull();
  });

  it("streak skips days with nothing decided and breaks on an imperfect day", () => {
    expect(streaks([true, null, true, false, true, true])).toEqual({ current: 2, best: 2 });
    expect(streaks([true, true, true, null])).toEqual({ current: 3, best: 3 });
    expect(followRate(["met", "not-recorded", "missed"])).toEqual({ met: 1, decided: 2, rate: 0.5 });
  });
});

describe("discipline streak (audit P2-1)", () => {
  const d = (over: Partial<DisciplineDay>): DisciplineDay => ({ journaled: true, traded: true, perfect: true, open: false, ...over });

  it("extends on a journaled day within the rules, a no-trade day included", () => {
    expect(disciplineDay(d({}))).toBe(true);
    expect(disciplineDay(d({ traded: false, perfect: null }))).toBe(true);
    expect(disciplineDay(d({ traded: false, perfect: true }))).toBe(true);
  });

  it("breaks on a missed rule, journaled or not", () => {
    expect(disciplineDay(d({ perfect: false }))).toBe(false);
    expect(disciplineDay(d({ journaled: false, perfect: false }))).toBe(false);
  });

  it("breaks on a trading day left unjournaled, even with every rule met", () => {
    expect(disciplineDay(d({ journaled: false }))).toBe(false);
  });

  it("skips a no-trade day you didn't journal, and today while open", () => {
    expect(disciplineDay(d({ journaled: false, traded: false, perfect: null }))).toBeNull();
    expect(disciplineDay(d({ open: true, perfect: false }))).toBeNull();
  });

  it("counts the current and best runs", () => {
    const days = [d({}), d({}), d({ perfect: false }), d({ traded: false, perfect: null }), d({ journaled: false, traded: false, perfect: null }), d({}), d({ open: true, journaled: false })];
    expect(disciplineStreak(days)).toEqual({ current: 2, best: 2 });
  });

  it("names the highest mark reached", () => {
    expect(disciplineMark(4)).toBeNull();
    expect(disciplineMark(5)).toBe(5);
    expect(disciplineMark(24)).toBe(10);
    expect(disciplineMark(50)).toBe(50);
    expect(disciplineMark(120)).toBe(50);
  });
});
