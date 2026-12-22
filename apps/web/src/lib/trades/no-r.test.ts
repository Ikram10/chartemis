import { describe, expect, it } from "vitest";
import type { GradeTrade } from "@/lib/grading/engine";
import { bulkStops, importedStopCheck, missingStopRows, movedStopReason, noRWinners } from "./moved-stop-rows";

const risk = { maxRiskPct: 1, discretionRiskPct: 0.5, drawdown: null };

describe("noRWinners", () => {
  const row = (net: number | null, rStatus: "ok" | "no-stop" | "invalid-stop" | "no-pip-value" | "missed", tradeType: "live" | "missed" = "live") => ({ net, rStatus, tradeType, r: rStatus === "ok" ? 1 : null });
  it("counts winning live trades with no R, by the reason", () => {
    expect(noRWinners([row(10, "ok"), row(10, "no-stop"), row(5, "invalid-stop"), row(5, "no-pip-value"), row(-5, "no-stop"), row(0, "no-stop"), row(null, "missed", "missed")])).toEqual({ total: 3, needStop: 2, noRate: 1 });
  });
  it("is null when every winner has an R", () => expect(noRWinners([row(10, "ok"), row(-1, "no-stop")])).toBeNull());
});

describe("importedStopCheck (the import preview)", () => {
  // The 11 Dec USD/CAD case: 0.2 pips × 3.1 lots × 6.97 = $4.32 risk on a 95,000 balance.
  const t = { direction: "long" as const, entry: 1.43465, stop: 1.43463, lots: 3.1, pipSize: 0.0001, pipValuePerLot: 6.97, gross: 722.22, commission: 15, swap: 0, balanceBefore: 95_000 };
  it("asks about a stop far under the smallest allowed risk, with the R it would give", () => {
    const c = importedStopCheck(t, risk)!;
    expect(c.check).toMatchObject({ reason: "small-risk", thresholdPct: 0.25 });
    expect(c.r).toBeCloseTo(707.22 / (0.2 * 3.1 * 6.97), 3);
    expect(movedStopReason(c)).toContain("Your smallest allowed risk is 0.50%");
  });
  it("doesn't ask about an ordinary stop, or a half-risk one", () => {
    expect(importedStopCheck({ ...t, stop: 1.43165 }, risk)).toBeNull();
    // 11.6 pips ≈ 0.264% of balance, just above half of 0.5%.
    expect(importedStopCheck({ ...t, stop: 1.43349 }, risk)).toBeNull();
  });
  it("with no balance or pip value, asks only under one of the instrument's own steps", () => {
    expect(importedStopCheck({ ...t, balanceBefore: null }, risk)?.check.reason).toBe("under-one-step");
    expect(importedStopCheck({ ...t, pipValuePerLot: null }, risk)).toMatchObject({ r: null, check: { reason: "under-one-step" } });
    expect(importedStopCheck({ ...t, stop: 1.4345, balanceBefore: null }, risk)).toBeNull();
  });
});

describe("missingStopRows", () => {
  const g = (slug: string, kind: "ok" | "no-stop" | "invalid-stop", net: number) =>
    ({ slug, rev: 2, dateLabel: "Fri, 11 Dec 2026", openTime: "14:02", pair: "EUR/USD", direction: "Long", entry: 1.1, stopField: kind === "invalid-stop" ? 1.1 : null, lots: 1, pipSize: 0.0001, pipValuePerLot: 10, gross: net, net, commission: 0, swap: 0, previous: null, rResult: { kind } }) as unknown as GradeTrade;
  it("lists trades with no usable stop, winners first, and says which you typed yourself", () => {
    const rows = missingStopRows([g("loss", "no-stop", -5), g("win", "invalid-stop", 5), g("ok", "ok", 5), g("mine", "no-stop", 9)], new Map([["loss", { source: "ctrader" }], ["win", { source: "ctrader" }], ["mine", { source: "manual" }]]));
    expect(rows.map((r) => [r.id, r.winner, r.typed, r.fileStop])).toEqual([["win", true, false, 1.1], ["mine", true, true, null], ["loss", false, false, null]]);
  });
});

describe("bulkStops (Confirm all shown)", () => {
  const row = (id: string, patch: object = {}) => ({ id, rev: 1, accountId: "a", source: "ctrader" as const, tradeType: "live" as const, stopSource: "inferred", rStatus: "ok" as const, stop: 1.1, ...patch });
  it("offers only shown, unconfirmed, checked stops that don't look moved, on active accounts", () => {
    const rows = [row("ready"), row("moved"), row("old"), row("typed", { stopSource: "typed" }), row("manual", { source: "manual" }), row("bad", { rStatus: "invalid-stop" }), row("norate", { rStatus: "no-pip-value" }), row("archived", { accountId: "b" }), row("missed", { tradeType: "missed" })];
    const b = bulkStops(rows, { checked: new Set(["ready", "moved", "archived"]), moved: new Set(["moved"]), activeAccounts: new Set(["a"]) });
    expect(b.ready.map((r) => r.id)).toEqual(["ready"]);
    expect([b.moved, b.unchecked, b.blocked]).toEqual([1, 1, 3]);
  });
});
