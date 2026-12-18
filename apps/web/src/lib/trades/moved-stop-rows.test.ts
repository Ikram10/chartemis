import { describe, expect, it } from "vitest";
import type { GradeTrade } from "@/lib/grading/engine";
import { correctionPreview, movedStopRows, stopPreviewOf, type StopProvenance } from "./moved-stop-rows";

const ikram = { maxRiskPct: 1, discretionRiskPct: 0.5, drawdown: { triggerPct: -5, reducedRiskPct: 0.5, restoreFraction: 0.5 } };

// The 11 Dec USD/CAD long: stop 0.2 pip under entry, $4.50 risk on about $95,000, +157R.
const trade = (over: Partial<GradeTrade> = {}): GradeTrade =>
  ({
    slug: "t1",
    rev: 3,
    pair: "USD/CAD",
    direction: "Long",
    dateLabel: "Fri, 11 Dec 2026",
    openTime: "14:02",
    entry: 1.43465,
    stopField: 1.43463,
    lots: 3.1,
    pipSize: 0.0001,
    pipValuePerLot: 6.97,
    gross: 722.22,
    commission: 15,
    swap: 0,
    balanceBefore: 95_000,
    rResult: { kind: "ok", r: 157.06, grossR: 160.5, costR: 3.33, risk: 4.5, stopPips: 0.2, netPnl: 707.22 },
    previous: null,
    ...over,
  }) as GradeTrade;

const prov = (over: Partial<StopProvenance> = {}) => new Map([["t1", { source: "ctrader", stopSource: "inferred", gradedCapPct: null, ...over }]]);

describe("movedStopRows (D4)", () => {
  it("lists the +157R trade, measured against your smallest allowed risk", () => {
    const [row] = movedStopRows([trade()], prov(), ikram);
    expect(row).toMatchObject({ id: "t1", rev: 3, stop: 1.43463, r: 157.06, basis: "current", check: { reason: "small-risk", thresholdPct: 0.25 } });
    expect(row!.riskPct).toBeCloseTo(0.0047, 4);
  });

  it("asks once: a stop you confirmed or typed, or one you entered by hand, is never listed", () => {
    expect(movedStopRows([trade()], prov({ stopSource: "typed" }), ikram)).toEqual([]);
    expect(movedStopRows([trade()], prov({ source: "manual" }), ikram)).toEqual([]);
  });

  it("never lists an ordinary half-risk trade", () => {
    const half = trade({ stopField: 1.4316, rResult: { kind: "ok", r: 1.5, grossR: 1.6, costR: 0.03, risk: 475, stopPips: 30.5, netPnl: 707.22 } });
    expect(movedStopRows([half], prov(), ikram)).toEqual([]);
  });

  it("a saved grade's lower cap is named as the basis", () => {
    const [row] = movedStopRows([trade({ previous: {} as GradeTrade["previous"] })], prov({ gradedCapPct: 0.4 }), ikram);
    expect(row).toMatchObject({ basis: "graded", graded: true, check: { thresholdPct: 0.2 } });
  });

  it("with no risk rule and no balance, falls back to the instrument's own step", () => {
    const [row] = movedStopRows([trade({ balanceBefore: null })], prov(), null);
    expect(row).toMatchObject({ basis: "step", check: { reason: "under-one-step" } });
  });
});

describe("correctionPreview", () => {
  const [row] = movedStopRows([trade()], prov(), ikram);
  it("works out the new R as the save will (net of costs)", () => {
    const p = correctionPreview(row!, 1.43165);
    expect(p.ok).toBe(true);
    if (p.ok) {
      // 30 pips × 3.1 lots × 6.97 = 648.21 risk; net 707.22 → about +1.09R.
      expect(p.risk).toBeCloseTo(648.21, 1);
      expect(p.r).toBeCloseTo(707.22 / 648.21, 2);
    }
  });
  it("refuses a stop on the wrong side or an unreadable one", () => {
    expect(correctionPreview(row!, 1.44)).toEqual({ ok: false, reason: "wrong-side" });
    expect(correctionPreview(row!, null)).toEqual({ ok: false, reason: "unreadable" });
  });
});

describe("movedStopRows edge cases", () => {
  it("a rule but no balance falls back to the instrument's step, not to a guess", () => {
    const [row] = movedStopRows([trade({ balanceBefore: null })], prov(), ikram);
    expect(row).toMatchObject({ basis: "step", check: { reason: "under-one-step" } });
  });
  it("a short whose stop sits just above entry is asked about", () => {
    const short = trade({ direction: "Short", entry: 1.05212, stopField: 1.05221, rResult: { kind: "ok", r: 31.97, grossR: 32.78, costR: 0.42, risk: 36, stopPips: 0.9, netPnl: 1_165 } });
    expect(movedStopRows([short], prov(), ikram)[0]).toMatchObject({ direction: "short", check: { reason: "small-risk" } });
  });
  it("no pip value: listed (the risk is known from the stored R) but the preview can't work out a new R", () => {
    const [row] = movedStopRows([trade({ pipValuePerLot: null })], prov(), ikram);
    expect(correctionPreview(row!, 1.43165)).toEqual({ ok: false, reason: "no-pip-value" });
  });
});

describe("stopPreviewOf (Codex P1)", () => {
  it("previews on the pip value at the entry rate, as the save does, never the one the result implies", () => {
    const input = stopPreviewOf({ direction: "long", entry: 1.43465, r: 157.06, lots: 3.1, pipSize: 0.0001, entryPipValuePerLot: 6.97, gross: 722.22, commission: 15, swap: 0, priceDigits: 5 });
    expect(input?.preview.pipValuePerLot).toBe(6.97);
    const p = correctionPreview(input!, 1.43165);
    // The save (stop-actions correctStop) computes R on grading data's pip value at entry: 6.97 here.
    expect(p.ok && p.r).toBeCloseTo(707.22 / (30 * 3.1 * 6.97), 6);
  });
  it("has no preview without a size, step or gross", () => {
    expect(stopPreviewOf({ direction: "long", entry: 1.1, r: null, lots: null, pipSize: 0.0001, entryPipValuePerLot: 10, gross: 5, commission: 0, swap: 0, priceDigits: 5 })).toBeUndefined();
  });
});
