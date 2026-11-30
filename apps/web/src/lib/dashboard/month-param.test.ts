import { describe, expect, it } from "vitest";
import { monthFromParams, monthHref, monthNav, shiftMonth } from "./month-param";

describe("the calendar's month in the URL", () => {
  it("opens on today's month, or the range's last month when it ends earlier", () => {
    expect(monthFromParams({}, "2026-11-19")).toEqual({ year: 2026, month: 11 });
    expect(monthFromParams({}, "2026-11-19", "2026-10-31")).toEqual({ year: 2026, month: 10 });
    expect(monthFromParams({ month: "2025-02" }, "2026-11-19")).toEqual({ year: 2025, month: 2 });
    expect(monthFromParams({ month: "2025-13" }, "2026-11-19")).toEqual({ year: 2026, month: 11 });
    expect(monthFromParams(new URLSearchParams("month=2026-01"), "2026-11-19")).toEqual({ year: 2026, month: 1 });
  });

  it("shifts across years", () => {
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
  });

  it("keeps every other param", () => {
    expect(monthHref("/", { symbol: ["EUR/USD", "USD/CAD"], month: "2026-01" }, { year: 2026, month: 2 })).toBe("/?symbol=EUR%2FUSD&symbol=USD%2FCAD&month=2026-02");
    expect(monthNav("/", { side: "long" }, { year: 2026, month: 11 })).toEqual({ prev: "/?side=long&month=2026-10", next: "/?side=long&month=2026-12", current: "/?side=long" });
  });
});
