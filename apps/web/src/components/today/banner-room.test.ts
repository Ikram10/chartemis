import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { KnownBuffer } from "@/lib/today/today";
import { BannerRoom, openAsOf } from "./banner-room";

const AT = "2026-11-19T10:42:00.000Z";
const room = (binding: KnownBuffer["binding"], typed: boolean) =>
  ({
    binding,
    open: typed ? { asks: ["highestEquity"], entry: { entry: { pnl: -1200, at: AT, dayStartEquity: null, highestEquityToday: null, highestEquity: null }, equity: 99_200 } } : null,
  }) as unknown as KnownBuffer;
const minute = (iso: string) => Math.floor(Date.parse(iso) / 60_000);

describe("when the limit is hit", () => {
  const render = (binding: KnownBuffer["binding"], money: number, age: number, typed = true) =>
    renderToStaticMarkup(createElement(BannerRoom, {
      room: { ...room(binding, typed), money, limits: {} } as KnownBuffer,
      account: "Sample",
      timeZone: "Europe/London",
      nowMs: Date.parse(AT) + age * 60_000,
    }));

  it("keeps a fresh timestamp at zero and warns from 30 minutes below zero", () => {
    const fresh = render("daily", 0, 29);
    expect(fresh).toContain("Nothing left today on Sample: the daily loss limit is hit");
    expect(fresh).toContain("open P&amp;L as of 10:42");
    expect(fresh).not.toContain("min old");
    const stale = render("max", -1, 30);
    expect(stale).toContain("open P&amp;L as of 10:42");
    expect(stale).toContain("30 min old");
  });

  it("omits freshness for a realised-only stop or missing entry", () => {
    expect(render("own", 0, 45)).not.toContain("as of");
    expect(render("daily", 0, 45, false)).not.toContain("as of");
  });
});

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
