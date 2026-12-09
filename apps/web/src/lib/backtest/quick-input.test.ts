import { describe, expect, it } from "vitest";
import { parseQuickRow } from "./quick-input";

const ok = { symbol: "EURUSD", openTime: "2026-03-23T08:20", closeTime: "2026-03-23T10:05", direction: "long", entry: 1.0862, stop: 1.0848, target: 1.089, exit: 1.089 };

describe("parseQuickRow", () => {
  it("rebuilds a good row", () => {
    expect(parseQuickRow(ok)).toEqual({ symbol: "EURUSD", row: { openTime: "2026-03-23T08:20", closeTime: "2026-03-23T10:05", direction: "long", entry: 1.0862, stop: 1.0848, target: 1.089, exit: 1.089, partials: [], exitReason: null } });
  });
  it("takes partial exits and the exit reason (V1.2 P1)", () => {
    const r = parseQuickRow({ ...ok, partials: [{ pct: 50, price: 1.0876, time: "2026-03-23T09:10" }], exitReason: "target" })?.row;
    expect(r?.partials).toEqual([{ pct: 50, price: 1.0876, time: "2026-03-23T09:10" }]);
    expect(r?.exitReason).toBe("target");
    expect(parseQuickRow({ ...ok, exitReason: null })?.row.exitReason).toBeNull();
  });
  it("takes the chart zone the row was typed in; absent stays unknown", () => {
    expect(parseQuickRow({ ...ok, chartZone: "America/New_York" })?.chartZone).toBe("America/New_York");
    expect(parseQuickRow({ ...ok, chartZone: null })?.chartZone).toBeNull();
    expect(parseQuickRow(ok)).not.toHaveProperty("chartZone");
    expect(parseQuickRow({ ...ok, chartZone: 3 })).toBeNull();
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
    ["an unknown exit reason", { ...ok, exitReason: "tp" }],
    ["partials as an object", { ...ok, partials: {} }],
    ["a partial of 100%", { ...ok, partials: [{ pct: 100, price: 1.0876, time: "2026-03-23T09:10" }] }],
    ["a partial of 0%", { ...ok, partials: [{ pct: 0, price: 1.0876, time: "2026-03-23T09:10" }] }],
    ["a partial with no price", { ...ok, partials: [{ pct: 50, price: null, time: "2026-03-23T09:10" }] }],
    ["a partial with a bad time", { ...ok, partials: [{ pct: 50, price: 1.0876, time: "09:10" }] }],
    ["six partials", { ...ok, partials: Array.from({ length: 6 }, () => ({ pct: 10, price: 1.0876, time: "2026-03-23T09:10" })) }],
  ])("refuses %s", (_, v) => {
    expect(parseQuickRow(v)).toBeNull();
  });
});

describe("parseQuickRow: MAE and MFE (audit P0-7)", () => {
  const base = { symbol: "EURUSD", openTime: "2026-03-23T08:20", closeTime: "2026-03-23T10:05", direction: "long", entry: 1.0862, stop: 1.0848, target: 1.089, exit: 1.089 };
  it("keeps both prices", () => {
    expect(parseQuickRow({ ...base, excursion: { mae: 1.0855, mfe: 1.0895 } })?.row.excursion).toEqual({ mae: 1.0855, mfe: 1.0895 });
  });
  it("absent or null is none", () => {
    expect(parseQuickRow(base)?.row.excursion).toBeUndefined();
    expect(parseQuickRow({ ...base, excursion: null })?.row.excursion).toBeUndefined();
  });
  it("one price, or one that doesn't read, makes the row unreadable", () => {
    expect(parseQuickRow({ ...base, excursion: { mae: 1.0855 } })).toBeNull();
    expect(parseQuickRow({ ...base, excursion: { mae: -1, mfe: 1.09 } })).toBeNull();
    expect(parseQuickRow({ ...base, excursion: [1, 2] })).toBeNull();
  });
});
