import { describe, expect, it } from "vitest";
import { positionSize } from "./size";

const EURUSD = { symbol: "EUR/USD", pipSize: 0.0001, pipValue: { kind: "fixed" as const, amount: 10 } };
const USDCAD = { symbol: "USD/CAD", pipSize: 0.0001, pipValue: { kind: "quoteDivided" as const, amount: 10 } };
const base = { direction: "long" as const, entry: 1.085, stop: 1.084, riskPct: 1, balance: 100_000, instrument: EURUSD, accountCurrency: "USD" };

describe("positionSize", () => {
  it("sizes 1% of 100,000 on a 10-pip EUR/USD stop at 10.00 lots", () => {
    const s = positionSize(base);
    expect(s).toMatchObject({ ok: true, lots: 10, aboveRisk: false });
    if (s.ok) {
      expect(s.stopPips).toBeCloseTo(10, 6);
      expect(s.risk).toBeCloseTo(1000, 6);
      expect(s.allowed).toBe(1000);
    }
  });

  it("rounds down, so the risk never exceeds the %", () => {
    const s = positionSize({ ...base, stop: 1.0843 }); // 7 pips: 14.2857… lots
    expect(s.ok && s.lots).toBe(14.28);
    expect(s.ok && s.risk).toBeLessThanOrEqual(1000);
  });

  it("works for shorts and for a quote-divided pip value at the entry rate", () => {
    const s = positionSize({ ...base, direction: "short", entry: 1.39, stop: 1.391, instrument: USDCAD });
    // $10 ÷ 1.39 ≈ $7.194 per pip; 1000 ÷ (10 × 7.194) = 13.9 lots.
    expect(s.ok && s.lots).toBe(13.9);
  });

  it("gives 0.01 lot with a warning when the stop is too wide for the balance", () => {
    const s = positionSize({ ...base, balance: 100, stop: 1.08 }); // $1 allowed, 50 pips
    expect(s).toMatchObject({ ok: true, lots: 0.01, aboveRisk: true });
  });

  it("refuses what it can't size, and never guesses", () => {
    expect(positionSize({ ...base, stop: 1.086 })).toEqual({ ok: false, problem: "stop" });
    expect(positionSize({ ...base, stop: base.entry })).toEqual({ ok: false, problem: "stop" });
    expect(positionSize({ ...base, riskPct: 0 })).toEqual({ ok: false, problem: "risk" });
    expect(positionSize({ ...base, balance: 0 })).toEqual({ ok: false, problem: "balance" });
    expect(positionSize({ ...base, entry: Number.NaN })).toEqual({ ok: false, problem: "entry" });
    expect(positionSize({ ...base, accountCurrency: "GBP" })).toEqual({ ok: false, problem: "pip-value" });
  });
});
