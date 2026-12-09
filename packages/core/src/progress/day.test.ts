import { describe, expect, it } from "vitest";
import { dayChecks, playbookMatchDay, PROGRESS_RULE_KEYS, type DayInput, type DayTrade } from "./day";

// The five trading-day rules; Day closed (audit P1-3) has its own tests below.
const RULES = PROGRESS_RULE_KEYS.filter((k) => k !== "day-closed").map((key) => ({ key, enabled: true, limitTime: key === "journal-by" ? "07:00" : null }));
// 19 Nov (fixtures.md): short EUR/USD 08:42, stop on the loss side, risk 1% of the balance, +1.95R.
const T19: DayTrade = {
  openedAt: "08:42:00",
  model: "SLQ",
  discretionary: false,
  awaitingModel: false,
  direction: "short",
  entry: 1.08425,
  stop: 1.08525,
  net: 1950,
  risk: 1000,
  commission: 50,
  swap: 0,
  riskPct: 0.92,
  capPct: 1,
};
const DAY: DayInput = { rules: RULES, planFirstSavedAt: "07:12:00", closed: false, now: "10:48", trades: [T19], worstRealisedPct: 0, dailyStopPct: -2 };

describe("dayChecks (4D-i: a day's Progress results, worked out on read)", () => {
  it("19 Nov (fixtures.md, Q65 after Q72): 4 met of 4 decided, 1 open; the plan is met, late", () => {
    const d = dayChecks(DAY);
    expect(d.outcomes).toEqual({ "journal-by": "met", "playbook-match": "met", "stop-loss-match": "met", "max-loss-per-trade": "met", "max-loss-per-day": "open" });
    expect(d.journal).toMatchObject({ outcome: "met", late: true });
    expect(d.score).toMatchObject({ met: 4, decided: 4, open: 1, perfect: null });
  });

  it("closed: Max loss per day decides on −2.00% met and −2.01% missed (Q64)", () => {
    expect(dayChecks({ ...DAY, closed: true, worstRealisedPct: -2 }).outcomes["max-loss-per-day"]).toBe("met");
    expect(dayChecks({ ...DAY, closed: true, worstRealisedPct: -2.01 }).outcomes["max-loss-per-day"]).toBe("missed");
    expect(dayChecks({ ...DAY, closed: true }).score.perfect).toBe(true);
  });

  it("Journal by at the limit to the second; after the first entry misses (Q72)", () => {
    expect(dayChecks({ ...DAY, planFirstSavedAt: "07:00:00" }).journal).toMatchObject({ outcome: "met", late: false });
    expect(dayChecks({ ...DAY, planFirstSavedAt: "08:42:01" }).outcomes["journal-by"]).toBe("missed");
    expect(dayChecks({ ...DAY, planFirstSavedAt: null, trades: [], now: "09:00" }).outcomes["journal-by"]).toBe("open");
  });

  it("a no-trade day closed: trade rules not applicable, nothing open; no plan and no trade skips Journal by", () => {
    const d = dayChecks({ ...DAY, planFirstSavedAt: null, trades: [], worstRealisedPct: null, closed: true });
    expect(d.outcomes).toEqual({ "journal-by": "not-applicable", "playbook-match": "not-applicable", "stop-loss-match": "not-applicable", "max-loss-per-trade": "not-applicable", "max-loss-per-day": "not-applicable" });
    expect(d.score).toMatchObject({ decided: 0, open: 0, perfect: null });
  });

  it("4C note: an imported trade waiting for its model keeps Playbook match open; discretionary still misses (Q113)", () => {
    expect(playbookMatchDay([{ model: null, discretionary: false, awaitingModel: true }])).toBe("open");
    expect(playbookMatchDay([T19, { model: null, discretionary: false, awaitingModel: true }])).toBe("open");
    expect(playbookMatchDay([{ ...T19, discretionary: true }, { model: null, discretionary: false, awaitingModel: true }])).toBe("missed");
  });

  it("a rule turned off isn't scored; Max loss per day off with no daily stop", () => {
    const d = dayChecks({ ...DAY, rules: RULES.map((r) => (r.key === "journal-by" ? { ...r, enabled: false } : r)), dailyStopPct: null });
    expect(d.outcomes["journal-by"]).toBeUndefined();
    expect(d.outcomes["max-loss-per-day"]).toBe("not-applicable");
    // Q61/Q62: today is unfinished, so it is never perfect yet, even with nothing open.
    expect(d.score).toMatchObject({ met: 3, decided: 3, open: 0, perfect: null });
  });

  it("D3/D4: a trade whose risk can't be checked keeps Max loss per trade open; a miss still decides it", () => {
    expect(dayChecks({ ...DAY, trades: [{ ...T19, risk: null, riskPct: null, riskUnchecked: true }] }).outcomes["max-loss-per-trade"]).toBe("open");
    const over = { ...T19, riskPct: 1.5 };
    expect(dayChecks({ ...DAY, trades: [over, { ...T19, risk: null, riskPct: null, riskUnchecked: true }] }).outcomes["max-loss-per-trade"]).toBe("missed");
  });

  it("D5: a swap credit (negative) shrinks the allowance by what it added to net", () => {
    const loss = { ...T19, net: -1060, risk: 1000, commission: 50, swap: -20, riskPct: 1 };
    // Allowed: risk + commission + swap = 1,030; a net of −1,060 is past it.
    expect(dayChecks({ ...DAY, trades: [loss] }).outcomes["max-loss-per-trade"]).toBe("missed");
    expect(dayChecks({ ...DAY, trades: [{ ...loss, net: -1030 }] }).outcomes["max-loss-per-trade"]).toBe("met");
  });

  it("Q142: before your journal start, Journal by is not recorded and left out of the score", () => {
    const d = dayChecks({ ...DAY, closed: true, planFirstSavedAt: null, journalRecorded: false });
    expect(d.outcomes["journal-by"]).toBe("not-recorded");
    expect(d.score).toMatchObject({ met: 4, decided: 4, perfect: true });
  });
});

describe("Day closed (audit P1-3, the Reflect rule)", () => {
  const ON = [{ key: "day-closed" as const, enabled: true, limitTime: null }];
  const base: DayInput = { rules: ON, planFirstSavedAt: null, closed: true, trades: [], worstRealisedPct: null, dailyStopPct: null };
  const trade = { openedAt: "08:00:00", model: "m", discretionary: false, awaitingModel: false, direction: "long", entry: 1.1, stop: 1.09, net: 10, risk: 10, commission: 0, swap: 0, riskPct: 1, capPct: 1 } as DayTrade;
  it("is met once you close the day, a no-trade day included", () => {
    expect(dayChecks({ ...base, journaled: true }).outcomes["day-closed"]).toBe("met");
  });
  it("stays open today until closed", () => {
    expect(dayChecks({ ...base, closed: false, now: "12:00", dayOver: false, trades: [trade] }).outcomes["day-closed"]).toBe("open");
  });
  it("misses a past day you traded or planned on and never closed", () => {
    expect(dayChecks({ ...base, trades: [trade] }).outcomes["day-closed"]).toBe("missed");
    expect(dayChecks({ ...base, planFirstSavedAt: "06:40:00" }).outcomes["day-closed"]).toBe("missed");
  });
  it("doesn't apply to a past day with no trade and no plan", () => {
    expect(dayChecks(base).outcomes["day-closed"]).toBe("not-applicable");
  });
  it("is not recorded before your journal start (Q142)", () => {
    expect(dayChecks({ ...base, trades: [trade], journalRecorded: false }).outcomes["day-closed"]).toBe("not-recorded");
  });
  it("turned off, it isn't scored", () => {
    expect(dayChecks({ ...base, rules: [{ key: "day-closed", enabled: false, limitTime: null }], trades: [trade] }).outcomes["day-closed"]).toBeUndefined();
  });
});
