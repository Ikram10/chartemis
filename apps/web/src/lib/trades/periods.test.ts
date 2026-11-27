import { describe, expect, it } from "vitest";
import { roundTo } from "../format";
import { LAB_LIST_ACCOUNT, LAB_LIST_ROWS } from "../../lab/app-shell-trades-list";
import { FIXTURE_SUMMARY } from "../../lab/fixtures";
import type { TradeListRow } from "./mapping";
import { periodFigures, tradingDays, tradingWeeks } from "./periods";

const A = [LAB_LIST_ACCOUNT];
const TZ = "Europe/London";

describe("Day and Week on the fixture month reproduce fixtures.md", () => {
  it("12 trading days, newest first; their figures add up to the Derived line", () => {
    const days = tradingDays(LAB_LIST_ROWS, A, TZ);
    expect(days).toHaveLength(12);
    expect(days[0]!.key).toBe("2026-11-19");
    expect(days[0]!.dateLabel).toBe("Thu, 19 Nov 2026");
    const total = periodFigures(LAB_LIST_ROWS, A);
    expect(roundTo(total.netR!, 2)).toBe(FIXTURE_SUMMARY.netR);
    expect(total.netMoney).toBeCloseTo(FIXTURE_SUMMARY.netUsd, 6);
    expect([total.wins, total.breakevens, total.losses]).toEqual([FIXTURE_SUMMARY.wins, FIXTURE_SUMMARY.breakevens, FIXTURE_SUMMARY.losses]);
    expect(total.profitFactor).toBeCloseTo(FIXTURE_SUMMARY.profitFactor, 2);
  });

  it("each week's net matches fixtures.md (16 Nov +3.78R, 9 Nov +3.03R, 2 Nov +3.76R), Mon–Fri tiles", () => {
    const weeks = tradingWeeks(LAB_LIST_ROWS, A, TZ);
    expect(weeks.map((w) => roundTo(w.figures.netR!, 2))).toEqual([3.78, 3.03, 3.76]);
    expect(weeks.map((w) => w.label)).toEqual(["16 – 20 Nov 2026", "9 – 13 Nov 2026", "2 – 6 Nov 2026"]);
    expect(weeks[0]!.days.map((d) => d.short)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"]);
    // Friday 20 Nov has no trades yet.
    expect(weeks[0]!.days[4]!.figures).toBeNull();
  });

  it("a day's curve runs from 0 at the first entry to the day's net at the last close", () => {
    const day = tradingDays(LAB_LIST_ROWS, A, TZ).find((d) => d.key === "2026-11-19")!;
    expect(day.curve[0]).toMatchObject({ money: 0, r: null });
    expect(day.curve.at(-1)!.money).toBeCloseTo(day.figures.netMoney!, 6);
    expect(day.curve.at(-1)!.r).toBeCloseTo(day.figures.netR!, 10);
  });
});

describe("period rules", () => {
  const base = LAB_LIST_ROWS[0]!;
  const row = (over: Partial<TradeListRow>): TradeListRow => ({ ...base, ...over });

  it("a trade with no R counts in money only; a missed trade not at all", () => {
    const f = periodFigures(
      [row({ id: "a", r: 1, net: 1000, result: "win" }), row({ id: "b", r: null, net: 300, rStatus: "no-stop", result: null }), row({ id: "c", tradeType: "missed", net: null, r: null })],
      A,
    );
    expect(f).toMatchObject({ trades: 2, withR: 1, wins: 1, netR: 1, netMoney: 1300 });
  });

  it("no money across currencies (Q93)", () => {
    const gbp = { ...LAB_LIST_ACCOUNT, id: "gbp", currency: "GBP" as const };
    const f = periodFigures([row({ id: "a" }), row({ id: "b", accountId: "gbp" })], [...A, gbp]);
    expect(f).toMatchObject({ netMoney: null, netPct: null, grossMoney: null, currency: null });
  });

  it("a trade belongs to the day it closed (overnight), as on the Dashboard", () => {
    const overnight = row({ id: "o", openedAt: "2026-11-18T21:00:00.000Z", closedAt: "2026-11-19T07:00:00.000Z" });
    expect(tradingDays([overnight], A, TZ)[0]!.key).toBe("2026-11-19");
  });

  it("a weekend day shows only when it has trades", () => {
    const sat = row({ id: "s", openedAt: "2026-11-21T10:00:00.000Z", closedAt: "2026-11-21T11:00:00.000Z" });
    expect(tradingWeeks([sat], A, TZ)[0]!.days.map((d) => d.short)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  });
});
