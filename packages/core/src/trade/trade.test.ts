import { describe, expect, it } from "vitest";
import { tagsFor } from "../config/taxonomy";
import { TZ_UK, zonedWallTimeToUtc } from "../time/zones";
import { deriveSession, deriveWindow } from "./derive";
import { checkExcursion } from "./excursion";
import { pipsBetween, pipValuePerLot } from "./pip";
import { TRADING_TEMPLATE_LONDON_NY as T, templateInstrument } from "../templates/trading";
import { computeR, DEFAULT_BREAKEVEN_R, isBreakeven, netPnl, type RInput } from "./r";
import { validateStop } from "./stop";

const uk = (y: number, mo: number, d: number, h: number, mi: number) => zonedWallTimeToUtc(y, mo, d, h, mi, TZ_UK);

/**
 * fixtures.md "Data-integrity fixture": 12 Oct 2026 EUR/USD long, 16 lots, $160 per pip,
 * entry 1.12016, exit 1.12086, commission $80, swap $0, gross $1,120, net $1,040.
 * Review stop 1.11979 (3.7 pips, about $592 risk).
 */
const oct12: RInput = {
  direction: "long",
  entry: 1.12016,
  stop: 1.11979,
  lots: 16,
  pipSize: 0.0001,
  pipValuePerLot: 10,
  grossPnl: 1120,
  commission: 80,
  swap: 0,
};

/** fixtures.md "19 Nov trade detail": short, entry 1.08425, SL 1.08525, 10 lots, costs −$50, net +$1,950. */
const nov19: RInput = {
  direction: "short",
  entry: 1.08425,
  stop: 1.08525,
  lots: 10,
  pipSize: 0.0001,
  pipValuePerLot: 10,
  grossPnl: 2000,
  commission: 50,
  swap: 0,
};

describe("validateStop (design-direction §3)", () => {
  it("accepts a stop on the loss side", () => {
    expect(validateStop("long", 1.12016, 1.11979)).toMatchObject({ ok: true });
    expect(validateStop("short", 1.08425, 1.08525)).toMatchObject({ ok: true });
  });

  it("rejects a stop equal to entry (TradeZella's 12 Oct stop field)", () => {
    expect(validateStop("long", 1.12016, 1.12016)).toEqual({ ok: false, reason: "stop-equals-entry" });
  });

  it("rejects a stop on the profit side", () => {
    expect(validateStop("long", 1.12016, 1.1205)).toEqual({ ok: false, reason: "stop-on-profit-side" });
    expect(validateStop("short", 1.08425, 1.084)).toEqual({ ok: false, reason: "stop-on-profit-side" });
  });

  it("throws on a stop or entry that is not a real price", () => {
    expect(() => validateStop("long", 1.12016, Number.NaN)).toThrow(RangeError);
    expect(() => validateStop("long", 1.12016, 0)).toThrow(RangeError);
    expect(() => validateStop("long", -1, 1.1)).toThrow(RangeError);
  });

  it("reports a missing stop", () => {
    expect(validateStop("long", 1.12016, null)).toEqual({ ok: false, reason: "no-stop" });
    expect(validateStop("long", 1.12016, undefined)).toEqual({ ok: false, reason: "no-stop" });
  });
});

describe("computeR — R is after commission and swap", () => {
  it("12 Oct trade: 3.7 pips, about $592 risk, gross ≈ 1.89R, net ≈ 1.76R, commission ≈ 0.14R", () => {
    const result = computeR(oct12);
    if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}`);
    expect(result.stopPips).toBeCloseTo(3.7, 6);
    expect(result.risk).toBeCloseTo(592, 6);
    expect(result.netPnl).toBe(1040);
    expect(result.grossR).toBeCloseTo(1.89, 2);
    expect(result.r).toBeCloseTo(1.76, 2);
    expect(result.costR).toBeCloseTo(0.135, 3);
    expect(result.grossR - result.costR).toBeCloseTo(result.r, 12);
  });

  it("12 Oct with TradeZella's stop field (= entry) gives a reason, never a blank or NaN", () => {
    expect(computeR({ ...oct12, stop: 1.12016 })).toEqual({ kind: "invalid-stop", reason: "stop-equals-entry" });
  });

  it("no stop gives no-stop", () => {
    expect(computeR({ ...oct12, stop: null })).toEqual({ kind: "no-stop" });
  });

  it("19 Nov trade: short, $1,000 risk, net +1.95R", () => {
    const result = computeR(nov19);
    if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}`);
    expect(result.risk).toBeCloseTo(1000, 6);
    expect(result.r).toBeCloseTo(1.95, 6);
  });

  it("a full stop-out with costs is worse than −1R", () => {
    const result = computeR({ ...nov19, grossPnl: -1000 });
    if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}`);
    expect(result.r).toBeCloseTo(-1.05, 6);
  });

  it("a swap credit raises net P&L", () => {
    expect(netPnl({ grossPnl: 100, commission: 7, swap: -2 })).toBe(95);
  });

  it("rejects a commission passed as a negative amount (fixtures.md writes costs as −$50)", () => {
    expect(() => computeR({ ...nov19, commission: -50 })).toThrow(RangeError);
    expect(() => netPnl({ grossPnl: 2000, commission: -50, swap: 0 })).toThrow(RangeError);
  });

  it("a trade with no stop reports no-stop even when other inputs are bad", () => {
    expect(computeR({ ...oct12, stop: null, lots: 0 })).toEqual({ kind: "no-stop" });
  });

  it("throws on impossible sizes instead of returning NaN", () => {
    expect(() => computeR({ ...oct12, lots: 0 })).toThrow(RangeError);
    expect(() => computeR({ ...oct12, pipValuePerLot: Number.NaN })).toThrow(RangeError);
  });
});

describe("isBreakeven — ±0.1R, boundary included (master-plan §1)", () => {
  it("default threshold is 0.1R", () => {
    expect(DEFAULT_BREAKEVEN_R).toBe(0.1);
  });

  it("fixture 11 Nov trade (+0.02R) is breakeven", () => {
    expect(isBreakeven(0.02)).toBe(true);
  });

  it("exactly ±0.10R is breakeven; ±0.11R is not", () => {
    expect(isBreakeven(0.1)).toBe(true);
    expect(isBreakeven(-0.1)).toBe(true);
    expect(isBreakeven(0.3 - 0.2)).toBe(true); // 0.09999999999999998
    expect(isBreakeven(0.11)).toBe(false);
    expect(isBreakeven(-0.11)).toBe(false);
  });

  it("the 12 Oct win and a full loss are not breakeven", () => {
    expect(isBreakeven(1.76)).toBe(false);
    expect(isBreakeven(-1)).toBe(false);
  });

  it("takes a per-account threshold", () => {
    expect(isBreakeven(0.15, 0.2)).toBe(true);
    expect(isBreakeven(0.02, 0)).toBe(false);
  });
});

describe("deriveWindow / deriveSession (design-direction §4, audit_rubric §4)", () => {
  it("12 Oct 07:17 UK (TradeZella showed 09:17, two hours ahead; Ikram, 18 Nov 2026) → 7 - 8am, london", () => {
    const open = uk(2026, 10, 12, 7, 17);
    expect(deriveWindow(open, T)).toBe("7 - 8am");
    expect(deriveSession(open, T)).toBe("london");
  });

  it("09:17 UK on a normal-period day → 9 - 10am", () => {
    expect(deriveWindow(uk(2026, 10, 12, 9, 17), T)).toBe("9 - 10am");
  });

  it("fixture 16 Nov 12:36 UK → 12 - 1pm, new york", () => {
    const open = uk(2026, 11, 16, 12, 36);
    expect(deriveWindow(open, T)).toBe("12 - 1pm");
    expect(deriveSession(open, T)).toBe("new york");
  });

  it("10:30 UK (London lull) has no window and no session tag", () => {
    const open = uk(2026, 11, 10, 10, 30);
    expect(deriveWindow(open, T)).toBeNull();
    expect(deriveSession(open, T)).toBeNull();
  });

  it("rubric example: 06:15 UK in a DST-mismatch week → 7 - 8am, london", () => {
    const open = uk(2027, 3, 15, 6, 15);
    expect(deriveWindow(open, T)).toBe("7 - 8am");
    expect(deriveSession(open, T)).toBe("london");
  });

  it("autumn mismatch week (27 Oct 2026): 11:30 UK → 12 - 1pm, new york; 09:30 UK → none", () => {
    expect(deriveWindow(uk(2026, 10, 27, 11, 30), T)).toBe("12 - 1pm");
    expect(deriveSession(uk(2026, 10, 27, 11, 30), T)).toBe("new york");
    expect(deriveWindow(uk(2026, 10, 27, 9, 30), T)).toBeNull();
    expect(deriveSession(uk(2026, 10, 27, 9, 30), T)).toBeNull();
  });

  it("boundaries: 07:00 in, 10:00 out, 12:00 in, 16:00 out", () => {
    expect(deriveWindow(uk(2026, 11, 10, 6, 59), T)).toBeNull();
    expect(deriveWindow(uk(2026, 11, 10, 7, 0), T)).toBe("7 - 8am");
    expect(deriveWindow(uk(2026, 11, 10, 9, 59), T)).toBe("9 - 10am");
    expect(deriveWindow(uk(2026, 11, 10, 10, 0), T)).toBeNull();
    expect(deriveWindow(uk(2026, 11, 10, 12, 0), T)).toBe("12 - 1pm");
    expect(deriveWindow(uk(2026, 11, 10, 15, 59), T)).toBe("3 - 4pm");
    expect(deriveWindow(uk(2026, 11, 10, 16, 0), T)).toBeNull();
  });

  it("only ever returns values that exist in the taxonomy", () => {
    const windows = tagsFor("executionWindow").map((t) => t.value);
    const sessions = tagsFor("session").map((t) => t.value);
    for (let hour = 0; hour < 24; hour++) {
      const open = uk(2026, 11, 10, hour, 30);
      const window = deriveWindow(open, T);
      const session = deriveSession(open, T);
      if (window !== null) expect(windows).toContain(window);
      if (session !== null) expect(sessions).toContain(session);
      expect(window === null).toBe(session === null);
    }
  });
});

describe("checkExcursion (design-direction §3, widened by Q6)", () => {
  it("flags TradeZella's 12 Oct MFE of 1.1195 on a long that entered at 1.12016 and exited at 1.12086", () => {
    expect(checkExcursion({ direction: "long", entry: 1.12016, exit: 1.12086, mae: 1.1189, mfe: 1.1195 })).toEqual({
      ok: false,
      flag: "data-quality",
      issues: ["mfe-worse-than-exit", "mfe-worse-than-entry"],
    });
  });

  it("Q6: flags a losing long whose MFE is below its entry, and whose MAE is above its exit", () => {
    // The doc rule alone passed this: MFE 1.0995 ≥ exit 1.0990, MAE 1.0990 ≤ entry 1.1000.
    expect(checkExcursion({ direction: "long", entry: 1.1, exit: 1.099, mae: 1.099, mfe: 1.0995 })).toMatchObject({
      ok: false,
      issues: ["mfe-worse-than-entry"],
    });
    expect(checkExcursion({ direction: "long", entry: 1.1, exit: 1.099, mae: 1.0992, mfe: 1.1 })).toMatchObject({
      ok: false,
      issues: ["mae-better-than-exit"],
    });
    // A losing short: MFE must be at or below entry, MAE at or above exit.
    expect(checkExcursion({ direction: "short", entry: 1.1, exit: 1.101, mae: 1.1008, mfe: 1.1003 })).toMatchObject({
      ok: false,
      issues: ["mfe-worse-than-entry", "mae-better-than-exit"],
    });
  });

  it("Q6: passes a losing trade whose excursion covers both entry and exit, boundaries included", () => {
    expect(checkExcursion({ direction: "long", entry: 1.1, exit: 1.099, mae: 1.099, mfe: 1.1 })).toEqual({ ok: true });
    expect(checkExcursion({ direction: "short", entry: 1.1, exit: 1.101, mae: 1.1012, mfe: 1.0996 })).toEqual({ ok: true });
  });

  it("passes a consistent long and a consistent short", () => {
    expect(checkExcursion({ direction: "long", entry: 1.12016, exit: 1.12086, mae: 1.1189, mfe: 1.1209 })).toEqual({ ok: true });
    expect(checkExcursion({ direction: "short", entry: 1.08425, exit: 1.08225, mae: 1.0847, mfe: 1.0822 })).toEqual({ ok: true });
  });

  it("allows MFE equal to exit and MAE equal to entry", () => {
    expect(checkExcursion({ direction: "long", entry: 1.1, exit: 1.102, mae: 1.1, mfe: 1.102 })).toEqual({ ok: true });
  });

  it("flags an MAE better than entry, for both directions", () => {
    expect(checkExcursion({ direction: "long", entry: 1.1, exit: 1.102, mae: 1.1005, mfe: 1.103 })).toMatchObject({
      ok: false,
      issues: ["mae-better-than-entry"],
    });
    expect(checkExcursion({ direction: "short", entry: 1.1, exit: 1.098, mae: 1.0995, mfe: 1.0985 })).toMatchObject({
      ok: false,
      issues: ["mfe-worse-than-exit", "mae-better-than-entry"],
    });
  });
});

describe("pipValuePerLot on the template instruments (risk_management §1)", () => {
  it("EUR/USD is $10 per pip per standard lot", () => {
    expect(pipValuePerLot(templateInstrument("EURUSD"))).toBe(10);
  });

  it("USD/CAD is $10 ÷ the USD/CAD rate (≈ $7.20 at 1.39)", () => {
    expect(pipValuePerLot(templateInstrument("USDCAD"), 1.39)).toBeCloseTo(7.19, 2);
  });

  it("USD/CAD needs a rate", () => {
    expect(() => pipValuePerLot(templateInstrument("USDCAD"))).toThrow(RangeError);
    expect(() => pipValuePerLot(templateInstrument("USDCAD"), 0)).toThrow(RangeError);
  });

  it("reads its numbers from the instrument, not a constant", () => {
    expect(pipValuePerLot({ symbol: "X", pipValue: { kind: "fixed", amount: 25 } })).toBe(25);
    expect(pipValuePerLot({ symbol: "Y", pipValue: { kind: "quoteDivided", amount: 100 } }, 2)).toBe(50);
  });

  it("pipsBetween uses the instrument's pip size", () => {
    expect(pipsBetween(1.08425, 1.08525, templateInstrument("EURUSD"))).toBeCloseTo(10, 9);
    expect(pipsBetween(2000, 1995, { pipSize: 0.1 })).toBeCloseTo(-50, 9);
    expect(() => pipsBetween(1, 2, { pipSize: 0 })).toThrow(RangeError);
  });
});
