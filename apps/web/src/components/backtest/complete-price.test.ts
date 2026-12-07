import { describe, expect, it } from "vitest";
import { completePrice, typoChecks } from "./price-entry";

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
