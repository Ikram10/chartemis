import { describe, expect, it } from "vitest";
import { roundTo } from "../format";
import { LAB_LIST_ACCOUNT, LAB_LIST_ROWS } from "../../lab/app-shell-trades-list";
import { FIXTURE_SUMMARY } from "../../lab/fixtures";
import type { TradeListRow } from "./mapping";
import { dayKeyOf, firstWholeWeek, monthPage, periodFigures, tradingDays, tradingWeeks } from "./periods";
import { disciplineOfRatings } from "@/lib/grading/view";
import { tradingWeeks as labWeeks } from "@/lab/trades-data";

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

  it("4C-ii: each week's Discipline from its stored grades equals the approved lab week's", () => {
    const weeks = tradingWeeks(LAB_LIST_ROWS, A, TZ);
    const lab = labWeeks();
    for (const w of weeks) {
      const live = disciplineOfRatings(w.rows.map((t) => t.rating));
      const approved = lab.find((x) => x.label === w.label)!.discipline;
      expect(live.graded, w.label).toBe(approved.reviewed);
      expect(live.score, w.label).toBeCloseTo(approved.score!, 9);
    }
  });

  it("a day's curve runs from 0 at the first entry to the day's net at the last close", () => {
    const day = tradingDays(LAB_LIST_ROWS, A, TZ).find((d) => d.key === "2026-11-19")!;
    expect(day.curve[0]).toMatchObject({ money: 0, r: null });
    expect(day.curve.at(-1)!.money).toBeCloseTo(day.figures.netMoney!, 6);
    expect(day.curve.at(-1)!.r).toBeCloseTo(day.figures.netR!, 10);
  });
});

describe("one month at a time (readiness plan 3.4)", () => {
  const items = ["2026-11-02", "2026-10-30", "2026-10-05", "2026-07-06"].map((key) => ({ key }));
  const at = (asked?: string) => {
    const p = monthPage(items, asked);
    return [p.month, p.items.length, p.earlier, p.later];
  };

  it("opens on the newest month and links the nearest months with trades", () => {
    expect(at()).toEqual(["2026-11", 1, "2026-10", null]);
    expect(at("2026-10")).toEqual(["2026-10", 2, "2026-07", "2026-11"]);
    expect(at("2026-07")).toEqual(["2026-07", 1, null, "2026-10"]);
  });

  it("falls back to the nearest earlier month, else the newest", () => {
    expect(at("2026-09")[0]).toBe("2026-07");
    expect(at("2026-01")[0]).toBe("2026-11");
    expect(at("soon")[0]).toBe("2026-11");
    expect(monthPage([], "2026-10")).toEqual({ items: [], month: "", earlier: null, later: null });
  });

  it("every day is on exactly one page", () => {
    const seen: string[] = [];
    for (let m: string | null | undefined; m !== null; ) {
      const p = monthPage(items, m);
      seen.push(...p.items.map((i) => i.key));
      m = p.earlier;
    }
    expect(seen).toEqual(items.map((i) => i.key));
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

  it("money and the band follow the selection, as the Dashboard: a GBP account selected with no GBP trades still means no money (Q93)", () => {
    const gbp = { ...LAB_LIST_ACCOUNT, id: "gbp", currency: "GBP" as const, startBalance: 50_000 };
    expect(periodFigures([row({ id: "a" })], [...A, gbp])).toMatchObject({ netMoney: null, netPct: null, currency: null });
    // Bands 0.1 and 0.3 differ, so a day uses ±0.1R: +0.25R on the 0.3 account is a breakeven trade but a winning day.
    const wide = { ...LAB_LIST_ACCOUNT, id: "wide", breakevenR: 0.3 };
    const f = periodFigures([row({ id: "w", accountId: "wide", r: 0.25 })], [...A, wide]);
    expect(f).toMatchObject({ breakevens: 1, wins: 0, result: "win" });
  });

  it("an overnight trade's day curve starts at the day's midnight, never the evening before", () => {
    const overnight = row({ id: "o", openedAt: "2026-11-18T21:00:00.000Z", closedAt: "2026-11-19T07:00:00.000Z" });
    const day = tradingDays([overnight], A, TZ)[0]!;
    expect(day.curve.map((p) => p.time)).toEqual(["00:00", "07:00"]);
  });

  it("a week tile counts the trades its figures use", () => {
    const missed = row({ id: "m", tradeType: "missed", net: null, r: null, closedAt: null, openedAt: "2026-11-17T09:00:00.000Z" });
    const week = tradingWeeks([missed, row({ id: "a", openedAt: "2026-11-17T10:00:00.000Z", closedAt: "2026-11-17T11:00:00.000Z" })], A, TZ)[0]!;
    expect(week.days.find((d) => d.key === "2026-11-17")).toMatchObject({ trades: 1 });
    expect(week.figures).toMatchObject({ trades: 1, missed: 1 });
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

describe("a period that mixes units (V1.2 P0-2)", () => {
  it("never adds lots to contracts, or pips to ticks", () => {
    const [a, b] = LAB_LIST_ROWS;
    const mixed = periodFigures([a!, { ...b!, sizeUnit: "contract", stepName: "tick" }], [LAB_LIST_ACCOUNT]);
    expect([mixed.volume, mixed.grossPips, mixed.sizeUnit, mixed.stepName]).toEqual([null, null, null, null]);
    const same = periodFigures([a!, b!], [LAB_LIST_ACCOUNT]);
    expect(same.volume).toBeCloseTo((a!.lots ?? 0) + (b!.lots ?? 0), 6);
    expect([same.sizeUnit, same.stepName]).toEqual(["lot", "pip"]);
  });

  it("names what it mixes, so its \"—\" says which units and steps (V1.2 P2-a)", () => {
    const [a, b] = LAB_LIST_ROWS;
    const mixed = periodFigures([{ ...a!, stepName: "point" }, { ...b!, sizeUnit: "contract", stepName: "tick" }], [LAB_LIST_ACCOUNT]);
    expect(mixed.mixedUnits).toEqual(["contract", "lot"]);
    expect(mixed.mixedSteps).toEqual(["tick", "point"]);
    const same = periodFigures([a!, b!], [LAB_LIST_ACCOUNT]);
    expect([same.mixedUnits, same.mixedSteps]).toEqual([[], []]);
  });
});

describe("a capped history shows whole weeks only (Codex, #268)", () => {
  const trade = (closedAt: string | null, tradeType = "live") => ({ closedAt, tradeType });

  it("starts at the Monday after the oldest close, whatever order or kind of trade is read", () => {
    // Wed 7 Oct 2026 is the oldest close: its week isn't whole, so the first whole one starts on the 12th.
    expect(firstWholeWeek([trade("2026-12-09T10:00:00Z"), trade("2026-10-07T10:00:00Z"), trade("2026-09-01T10:00:00Z", "missed"), trade(null)], "UTC")).toBe("2026-10-12");
    // Late on a Sunday in New York it is already Monday in UTC.
    expect(firstWholeWeek([trade("2026-10-12T01:00:00Z")], "America/New_York")).toBe("2026-10-12");
    expect(firstWholeWeek([trade("2026-10-12T01:00:00Z")], "UTC")).toBe("2026-10-19");
    expect(firstWholeWeek([trade(null)], "UTC")).toBeNull();
  });

  it("keeps a filtered trade in every week after that one", () => {
    const from = firstWholeWeek([trade("2026-10-07T10:00:00Z"), trade("2026-12-02T10:00:00Z"), trade("2026-12-09T10:00:00Z")], "UTC")!;
    const picked = [LAB_LIST_ROWS[0]!, LAB_LIST_ROWS[1]!].map((t, i) => ({ ...t, closedAt: i ? "2026-12-02T10:00:00Z" : "2026-12-09T10:00:00Z" }));
    expect(picked.filter((t) => dayKeyOf(t, "UTC") >= from)).toHaveLength(2);
  });
});
