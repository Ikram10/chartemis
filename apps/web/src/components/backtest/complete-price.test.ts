import { describe, expect, it } from "vitest";
import { completePrice, stopDistancesBySymbol, typoChecks, usualStopDistance } from "./price-entry";

describe("completePrice (V1.2 P1: a short price completed from the last entry)", () => {
  it.each([
    ["620", "1.08425", "1.08620"],
    ["8620", "1.08425", "1.08620"],
    ["39100", "39012.0", "39100"],
    ["2655", "2650.123", "2655"],
    ["151", "150.123", "150.151"],
    ["2", "39012.0", "39012.2"],
    ["5", "1.08425", "1.08425"],
    ["0", "1.08425", "1.08420"],
    ["31", "5123.5", "31"],
    ["1.0862", "1.08425", "1.0862"],
    ["108620", "1.08425", "108620"],
    ["086200", "1.08425", "086200"],
    ["", "1.08425", ""],
    ["620", null, "620"],
    ["6,20", "1.08425", "6,20"],
  ])("%s after %s → %s", (typed, prefix, want) => {
    expect(completePrice(typed, prefix)).toBe(want);
  });
});

describe("typoChecks (ux-review V1.2 P1: a likely typo makes Save ask once)", () => {
  const prices = (entry: string, stop = "", target = "", exit = "") => ({ entry, stop, target, exit });
  it("names a short price completed far from the last entry", () => {
    const shown = prices("10848");
    const row = prices(completePrice("10848", "1.08620"));
    expect(row.entry).toBe("1.10848");
    expect(typoChecks(shown, row, "1.08620").map((x) => x.field)).toEqual(["entry"]);
  });
  it("names a whole entry far from the last entry, and a far stop", () => {
    const r = prices("108480", "1.08580", "", "1.08700");
    expect(typoChecks(r, r, "1.08620").map((x) => x.field)).toEqual(["entry", "stop", "exit"]);
  });
  it("lets a near completion and a near row through", () => {
    const shown = prices("480", "440", "", "560");
    const row = { entry: "1.08480", stop: "1.08440", target: "", exit: "1.08560" };
    expect(typoChecks(shown, row, "1.08620")).toEqual([]);
  });
  it("without a last entry checks only against entry", () => {
    const r = prices("1.08620", "1.20000");
    expect(typoChecks(r, r, null).map((x) => x.field)).toEqual(["stop"]);
  });
});

describe("the usual stop (V1.2 P2): a stop far from the session's median on the pair asks first", () => {
  const usual = (d: number[]) => ({ distance: usualStopDistance(d)!, stepSize: 0.0001, steps: "pips", label: "EUR/USD" });
  const r = (stop: string) => ({ entry: "1.08620", stop, target: "", exit: "1.08700" });
  it("needs 5 earlier stops; the median of an even count is the mean of the middle two", () => {
    expect(usualStopDistance([0.0004, 0.0005, 0.0006, 0.0007])).toBeNull();
    expect(usualStopDistance([0.0004, 0.0005, 0.0006, 0.0007, 0.0008])).toBeCloseTo(0.0006, 10);
    expect(usualStopDistance([0.0004, 0.0005, 0.0006, 0.0007, 0.0008, 0.0012])).toBeCloseTo(0.00065, 10);
    expect(usualStopDistance([0, -1, Number.NaN, 0.0004, 0.0005])).toBeNull();
  });
  it("asks over 3× or under ⅓ of the usual; exactly 3× and ⅓ pass", () => {
    const u = usual([0.0004, 0.0005, 0.0006, 0.0007, 0.0008]);
    expect(typoChecks(r("1.08440"), r("1.08440"), null, u)).toEqual([]); // 18 pips = 3×
    expect(typoChecks(r("1.08600"), r("1.08600"), null, u)).toEqual([]); // 2 pips = ⅓
    expect(typoChecks(r("1.08420"), r("1.08420"), null, u)).toEqual([{ field: "stop", text: "Stop is 3.3× your usual 6 pips on EUR/USD." }]);
    expect(typoChecks(r("1.08610"), r("1.08610"), null, u)).toEqual([{ field: "stop", text: "Stop is 0.17× your usual 6 pips on EUR/USD." }]);
  });
  it("replaces the 5% stop rule; without a usual stop the 5% rule stays", () => {
    const far = { entry: "1.08620", stop: "1.02000", target: "", exit: "" };
    expect(typoChecks(far, far, null, usual([0.06, 0.06, 0.06, 0.06, 0.07])).map((x) => x.field)).toEqual([]);
    expect(typoChecks(far, far, null, null).map((x) => x.text)).toEqual(["Stop is 6.1% from entry."]);
  });
  it("keeps the 5% floor while the usual stop is inside 5% of entry", () => {
    const u = usual([0.03, 0.03, 0.03, 0.03, 0.03]); // 3% of 1.0862 is about 0.0326
    const wide = { entry: "1.08620", stop: "1.00000", target: "", exit: "" }; // 7.9%, 2.9×
    expect(typoChecks(wide, wide, null, u).map((x) => x.text)).toEqual(["Stop is 7.9% from entry."]);
  });
  it("groups stop distances by symbol, skipping trades with no stop", () => {
    expect(stopDistancesBySymbol([{ symbol: "EURUSD", entry: 1.1, stop: 1.0995 }, { symbol: "EURUSD", entry: 1.1, stop: null }, { symbol: "USDCAD", entry: 1.3, stop: 1.301 }])).toEqual({ EURUSD: [expect.closeTo(0.0005, 10)], USDCAD: [expect.closeTo(0.001, 10)] });
  });
});
