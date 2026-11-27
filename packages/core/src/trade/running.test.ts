import { describe, expect, it } from "vitest";
import { checkExcursion, checkExcursionFills } from "./excursion";
import { runningPoints } from "./running";

describe("runningPoints (design-direction §3)", () => {
  const base = { direction: "long" as const, entry: 1.1, entryTime: "08:00:00", lots: 10, pipSize: 0.0001, pipValuePerLot: 10, costs: 50 };

  it("starts at minus the costs and ends at the stored net", () => {
    // 20 pips × 10 lots × $10 = $2,000 gross; net after $50 commission and a $30 swap = $1,920.
    const p = runningPoints({ ...base, exits: [{ time: "09:00:00", label: "Exit", price: 1.102, lots: 10 }], net: 1920 });
    expect(p[0]).toEqual({ time: "08:00:00", label: "Entry", money: -50, pips: 0 });
    expect(p[1]).toMatchObject({ time: "09:00:00", label: "Exit", money: 1920 });
    expect(p[1]!.pips).toBeCloseTo(20, 9);
  });

  it("values the lots still open at each partial's price", () => {
    // Half at +10 pips: realised $500, the other 5 lots open at +10 pips = $500 → $1,000 − $50.
    const p = runningPoints({
      ...base,
      exits: [
        { time: "08:30:00", label: "Partial", price: 1.101, lots: 5 },
        { time: "09:00:00", label: "Exit", price: 1.103, lots: 5 },
      ],
      net: 1950,
    });
    expect(p[1]).toMatchObject({ time: "08:30:00", label: "Partial", money: 950 });
    expect(p[1]!.pips).toBeCloseTo(10, 9);
    // Last: (10 × 5 + 30 × 5) ÷ 10 = 20 pips; money is the stored net.
    expect(p[2]).toMatchObject({ time: "09:00:00", label: "Exit", money: 1950 });
    expect(p[2]!.pips).toBeCloseTo(20, 9);
  });

  it("works for shorts", () => {
    const p = runningPoints({ ...base, direction: "short", exits: [{ time: "09:00:00", label: "Exit", price: 1.099, lots: 10 }], net: 950 });
    expect(p[1]!.pips).toBeCloseTo(10, 10);
  });
});

describe("checkExcursionFills (Q6 on every fill, Q129)", () => {
  it("with one entry and one exit it agrees with checkExcursion", () => {
    const cases = [
      { mae: 1.1189, mfe: 1.1195 },
      { mae: 1.119, mfe: 1.1215 },
      { mae: 1.1205, mfe: 1.1215 },
    ];
    for (const { mae, mfe } of cases) {
      expect(checkExcursionFills({ direction: "long", entries: [1.12016], exits: [1.12086], mae, mfe })).toEqual(
        checkExcursion({ direction: "long", entry: 1.12016, exit: 1.12086, mae, mfe }),
      );
    }
  });

  it("a long's MFE must reach the best partial, not just the average exit", () => {
    // Exits at 1.1010 and 1.1030 (average 1.1020): an MFE of 1.1025 passes the average but not the fills.
    const r = checkExcursionFills({ direction: "long", entries: [1.1], exits: [1.101, 1.103], mae: 1.0995, mfe: 1.1025 });
    expect(r).toEqual({ ok: false, flag: "data-quality", issues: ["mfe-worse-than-exit"] });
    expect(checkExcursionFills({ direction: "long", entries: [1.1], exits: [1.101, 1.103], mae: 1.0995, mfe: 1.103 })).toEqual({ ok: true });
  });

  it("a short's MAE must reach above the highest fill", () => {
    const r = checkExcursionFills({ direction: "short", entries: [1.1], exits: [1.099, 1.1005], mae: 1.1003, mfe: 1.098 });
    expect(r).toEqual({ ok: false, flag: "data-quality", issues: ["mae-better-than-exit"] });
  });

  it("refuses a non-positive price", () => {
    expect(() => checkExcursionFills({ direction: "long", entries: [1.1], exits: [1.101], mae: 0, mfe: 1.102 })).toThrow(RangeError);
  });
});
