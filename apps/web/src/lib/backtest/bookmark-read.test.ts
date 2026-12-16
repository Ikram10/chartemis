import { describe, expect, it } from "vitest";
import { readBookmark } from "./bookmark-read";

const GOOD = {
  at: "2026-03-17T10:35",
  zone: "Europe/London",
  symbol: "EURUSD",
  timeframe: "M5",
  chartUrl: "https://www.tradingview.com/chart/abc/",
  skipped: [{ at: "2026-03-17T09:10", note: "No displacement" }],
  next: "Wait for the sweep",
  openTrade: { direction: "long", entry: 1.0921, plan: "Hold" },
};

describe("readBookmark", () => {
  it("reads the stored shape", () => {
    expect(readBookmark(GOOD)).toEqual(GOOD);
    expect(readBookmark({ ...GOOD, timeframe: null, chartUrl: null, next: null, openTrade: null, skipped: [] })).not.toBeNull();
  });
  it.each([
    ["not an object", "x"],
    ["a list", [GOOD]],
    ["an extra key", { ...GOOD, extra: 1 }],
    ["a missing key", { ...GOOD, next: undefined }],
    ["a number for at", { ...GOOD, at: 1 }],
    ["skipped not a list", { ...GOOD, skipped: {} }],
    ["21 skipped", { ...GOOD, skipped: Array.from({ length: 21 }, () => GOOD.skipped[0]) }],
    ["a skipped item with a third key", { ...GOOD, skipped: [{ at: "x", note: "y", z: 1 }] }],
    ["a side that isn't long or short", { ...GOOD, openTrade: { direction: "up", entry: 1, plan: "x" } }],
    ["an entry as text", { ...GOOD, openTrade: { direction: "long", entry: "1", plan: "x" } }],
    ["an infinite entry", { ...GOOD, openTrade: { direction: "long", entry: Infinity, plan: "x" } }],
    ["a huge link", { ...GOOD, chartUrl: `https://x.example/${"a".repeat(1000)}` }],
  ])("refuses %s", (_label, raw) => {
    expect(readBookmark(raw)).toBeNull();
  });
});
