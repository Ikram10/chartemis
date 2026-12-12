import { describe, expect, it } from "vitest";
import type { KnownBuffer } from "@/lib/today/today";
import { openAsOf } from "./banner-room";

const AT = "2026-11-19T10:42:00.000Z";
const room = (binding: KnownBuffer["binding"], typed: boolean) =>
  ({
    binding,
    open: typed ? { asks: ["highestEquity"], entry: { entry: { pnl: -1200, at: AT, dayStartEquity: null, highestEquityToday: null, highestEquity: null }, equity: 99_200 } } : null,
  }) as unknown as KnownBuffer;
const minute = (iso: string) => Math.floor(Date.parse(iso) / 60_000);

describe("the banner's open P&L freshness (Codex review W1)", () => {
  it("says when the open P&L was typed, in your zone", () => {
    expect(openAsOf(room("daily", true), minute("2026-11-19T10:48:00Z"), "Europe/London")).toEqual({ time: "10:42", age: null });
  });
  it("says how old it is from 30 minutes", () => {
    expect(openAsOf(room("max", true), minute("2026-11-19T11:11:00Z"), "Europe/London")?.age).toBeNull();
    expect(openAsOf(room("max", true), minute("2026-11-19T11:12:00Z"), "Europe/London")?.age).toBe(30);
  });
  it("has no age before the client clock is known", () => {
    expect(openAsOf(room("daily", true), null, "Europe/London")).toEqual({ time: "10:42", age: null });
  });
  it("says nothing when your own daily stop binds (realised only) or nothing was typed", () => {
    expect(openAsOf(room("own", true), minute(AT), "Europe/London")).toBeNull();
    expect(openAsOf(room("daily", false), minute(AT), "Europe/London")).toBeNull();
  });
});
