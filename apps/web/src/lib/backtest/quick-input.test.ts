import { describe, expect, it } from "vitest";
import { parseQuickRow } from "./quick-input";

const ok = { symbol: "EURUSD", openTime: "2026-03-23T08:20", closeTime: "2026-03-23T10:05", direction: "long", entry: 1.0862, stop: 1.0848, target: 1.089, exit: 1.089 };

describe("parseQuickRow", () => {
  it("rebuilds a good row", () => {
    expect(parseQuickRow(ok)).toEqual({ symbol: "EURUSD", row: { openTime: "2026-03-23T08:20", closeTime: "2026-03-23T10:05", direction: "long", entry: 1.0862, stop: 1.0848, target: 1.089, exit: 1.089 } });
  });
  it("takes no target as null", () => {
    expect(parseQuickRow({ ...ok, target: null })?.row.target).toBeNull();
    expect(parseQuickRow({ ...ok, target: undefined })?.row.target).toBeNull();
  });
  it.each([
    ["no object", null],
    ["a list", [ok]],
    ["a blank symbol", { ...ok, symbol: " " }],
    ["a long symbol", { ...ok, symbol: "X".repeat(33) }],
    ["a bad time", { ...ok, openTime: "2026-03-23 08:20" }],
    ["an hour of 24", { ...ok, closeTime: "2026-03-23T24:00" }],
    ["month 13", { ...ok, openTime: "2026-13-01T08:20" }],
    ["a bad side", { ...ok, direction: "buy" }],
    ["a text price", { ...ok, entry: "1.08" }],
    ["a zero stop", { ...ok, stop: 0 }],
    ["a missing exit", { ...ok, exit: null }],
    ["an infinite target", { ...ok, target: Infinity }],
    ["a negative target", { ...ok, target: -1 }],
  ])("refuses %s", (_, v) => {
    expect(parseQuickRow(v)).toBeNull();
  });
});
