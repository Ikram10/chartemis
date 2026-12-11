import { describe, expect, it } from "vitest";
import { formatUsd, MASK, MONEY_HIDDEN, sumAmounts, unitFor, unitIn, valueIn, type Amount, useViewMode } from "./view-mode";

const ctx = { startingBalance: 100_000 };
const win: Amount = { r: 1.95, usd: 1950, pips: 20 };
const loss: Amount = { r: -1.0625, usd: -1062.5, pips: -8 };
const breakeven: Amount = { r: -0.0625, usd: -62.5, pips: 0 };

const show = (a: Amount, mode: Parameters<typeof unitFor>[0]) => unitFor(mode).full(valueIn(a, mode, ctx));

describe("view modes", () => {
  it("R is the net R with a sign", () => {
    expect([show(win, "r"), show(loss, "r"), show(breakeven, "r")]).toEqual(["+1.95R", "−1.06R", "−0.06R"]);
  });

  it("$ is the net amount in account currency", () => {
    expect([show(win, "currency"), show(loss, "currency"), show(breakeven, "currency")]).toEqual([
      "+$1,950.00",
      "−$1,062.50",
      "−$62.50",
    ]);
  });

  it("% is net dollars over the starting balance", () => {
    expect([show(win, "percent"), show(loss, "percent")]).toEqual(["+1.95%", "−1.06%"]);
  });

  it("pips are the gross price move, labelled as such", () => {
    expect([show(win, "pips"), show(loss, "pips"), show(breakeven, "pips")]).toEqual(["+20.0 pips", "−8.0 pips", "0.0 pips"]);
    expect(unitFor("pips").name).toBe("gross pips");
  });

  it("privacy shows results in R and hides money (Ikram, 19 Nov 2026)", () => {
    expect(show(win, "privacy")).toBe("+1.95R");
    expect(unitFor("privacy").tick(2)).toBe("2R");
    expect(valueIn(win, "privacy", ctx)).toBe(1.95);
    expect(MONEY_HIDDEN.full(1_950)).toBe(MASK);
    expect(MONEY_HIDDEN.tick(1_950)).toBe("");
  });

  it("a balance is unsigned", () => {
    expect(unitFor("currency", { signed: false }).full(110_554.45)).toBe("$110,554.45");
    expect(formatUsd(-5, { signed: false })).toBe("−$5.00");
  });

  it("the month total adds unrounded amounts and rounds once (−1.125 → −1.13)", () => {
    const total = sumAmounts([breakeven, loss]);
    expect(total.r).toBeCloseTo(-1.125, 10);
    expect(unitFor("r").full(total.r)).toBe("−1.13R");
    expect(unitFor("currency").full(total.usd)).toBe("−$1,125.00");
  });

  it("pips are never called net; ticks keep their decimals at small steps", () => {
    expect(unitFor("pips").netName).toBe("gross pips");
    expect(unitFor("r").netName).toBe("net R");
    expect([-1.5, -1, -0.5, 0].map((v) => unitFor("percent").tick(v, 0.5))).toEqual(["−1.5%", "−1.0%", "−0.5%", "0.0%"]);
    expect(unitFor("percent").tick(-2, 1)).toBe("−2%");
  });

  it("axis ticks are short", () => {
    expect(unitFor("currency").tick(4000)).toBe("$4k");
    expect(unitFor("currency").tick(-500)).toBe("−$500");
    expect(unitFor("r").tick(-2)).toBe("−2R");
  });

  it("formats GBP and EUR accounts with their real currency symbol (P0-3)", () => {
    const gbp = unitFor("currency", { currency: "GBP" });
    expect(gbp.name).toBe("£");
    expect(gbp.netName).toBe("net £");
    expect(gbp.full(1_950)).toBe("+£1,950.00");
    expect(gbp.full(-1_062.5)).toBe("−£1,062.50");
    expect(gbp.tick(4_000)).toBe("£4k");
    expect(gbp.tick(-500)).toBe("−£500");

    const eur = unitIn("currency", "pip", { signed: false, currency: "EUR" });
    expect(eur.name).toBe("€");
    expect(eur.netName).toBe("net €");
    expect(eur.full(110_554.45)).toBe("€110,554.45");
    expect(eur.tick(2_500)).toBe("€2.5k");
  });
});

describe("privacy toggle (Ikram, 8 Dec 2026)", () => {
  it("turns privacy on and returns to the last unit", () => {
    useViewMode.setState({ mode: "r", lastUnit: "r" });
    useViewMode.getState().setMode("currency");
    useViewMode.getState().togglePrivacy();
    expect(useViewMode.getState().mode).toBe("privacy");
    useViewMode.getState().togglePrivacy();
    expect(useViewMode.getState().mode).toBe("currency");
    useViewMode.setState({ mode: "r", lastUnit: "r" });
  });
});
