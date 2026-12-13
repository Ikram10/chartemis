import { describe, expect, it } from "vitest";
import { FIXTURE_SUMMARY } from "./fixtures";
import { compareGroups, recaps, yearCalendar } from "./reports-data";
import { LAB_CALENDAR, LAB_DAY_TIME, LAB_GRADES, LAB_RECAPS, LAB_RISK, LAB_SYMBOLS, LAB_WINS_LOSSES, labCompare, labRecap } from "./reports-5d";

/**
 * The 5D builders on the fixture month reproduce the approved lab figures (Compare, Calendar,
 * Recaps) and the Derived line (rules-auditor D4, 30 Nov 2026).
 */
describe("Compare through lib/reports/compare", () => {
  const { sides } = labCompare({});
  const [oldA, oldB] = compareGroups();

  it("the sample matches the approved comparison", () => {
    for (const [side, old] of [
      [sides![0], oldA],
      [sides![1], oldB],
    ] as const) {
      expect(side.trades).toBe(old.stats.trades);
      expect(side.net.r).toBeCloseTo(old.stats.net.r, 12);
      expect(side.net.usd).toBeCloseTo(old.stats.net.usd, 6);
      expect(side.winRatePct).toBe(old.stats.winRatePct);
      expect(side.expectancyR).toBeCloseTo(old.stats.expectancyR!, 12);
      expect(side.deepestFallR).toBeCloseTo(old.deepestFallR, 12);
      expect(side.cumulative.at(-1)!.cum.r).toBeCloseTo(old.cumulative.at(-1)!.cum.r, 12);
    }
    expect(sides!.map((s) => s.label)).toEqual(["EUR/USD", "USD/CAD"]);
  });

  it("a group's params come from the URL with its prefix", () => {
    const { sides: s } = labCompare({ "a.side": "short", "b.range": "custom", "b.from": "2026-11-16", "b.to": "2026-11-20" });
    expect(s![0].label).toBe("Short");
    expect(s![1].trades).toBe(4);
  });
});

describe("Calendar through lib/reports/calendar", () => {
  const old = yearCalendar(2026);

  it("every November cell matches the approved year calendar", () => {
    const cells = LAB_CALENDAR.months[10]!.weeks.flat();
    const oldCells = old.find((m) => m.month === 11)!.weeks.flat();
    expect(cells.length).toBe(oldCells.length);
    cells.forEach((c, i) => {
      const o = oldCells[i];
      if (!c || !o) {
        expect(c).toBe(o);
        return;
      }
      expect([c.date, c.result, c.trades]).toEqual([o.date, o.result, o.trades]);
      expect(c.net?.r ?? null).toBe(o.net?.r ?? null);
    });
  });

  it("the month's net is the Derived line; today is marked", () => {
    expect(LAB_CALENDAR.monthNet!.r).toBeCloseTo(FIXTURE_SUMMARY.netR, 2);
    expect(LAB_CALENDAR.today).toBe(19);
  });
});

describe("Recaps through lib/reports/recaps", () => {
  it("the list and each recap match the approved recaps", () => {
    const old = recaps();
    expect(LAB_RECAPS.map((r) => [r.trades, r.sample, r.kind])).toEqual(old.map((r) => [r.stats.trades, r.sample, r.kind]));
    expect(LAB_RECAPS.map((r) => r.id)).toEqual(["monthly-2026-11-01", "weekly-2026-11-09", "weekly-2026-11-02"]);
    const month = labRecap("monthly-2026-11-01")!;
    expect(month.stats.net.r).toBeCloseTo(FIXTURE_SUMMARY.netR, 2);
    expect(month.ruleBreaks.trades).toHaveLength(2);
    expect(month.ruleBreaks.netR).toBeCloseTo(-2.1125, 4);
    expect(labRecap("weekly-2026-11-16")).toBeNull();
  });
});

describe("Bucket reports add up to the Derived line", () => {
  const sum = (bs: readonly { trades: number; net: { r: number | null } }[]) => ({ trades: bs.reduce((a, b) => a + b.trades, 0), r: bs.reduce((a, b) => a + (b.net.r ?? 0), 0) });

  it("every section of Day & time, Symbols and Risk covers the 12 trades and +10.57R", () => {
    for (const s of [...LAB_DAY_TIME, ...LAB_SYMBOLS, ...LAB_RISK.sections]) {
      const t = sum(s.buckets);
      expect([s.id, t.trades]).toEqual([s.id, FIXTURE_SUMMARY.trades]);
      expect(t.r).toBeCloseTo(FIXTURE_SUMMARY.netR, 2);
    }
  });

  it("Wins vs losses is 5 / 3 / 4", () => {
    expect([LAB_WINS_LOSSES.win.trades, LAB_WINS_LOSSES.breakeven.trades, LAB_WINS_LOSSES.loss.trades]).toEqual([5, 3, 4]);
    expect(LAB_WINS_LOSSES.noR).toBe(0);
  });

  it("no trade above the cap; 19 Nov (ungraded) is not checked; no day past the stop", () => {
    expect(LAB_RISK.adherence.above).toBeNull();
    expect(LAB_RISK.adherence.checked).toBe(11);
    expect(LAB_RISK.adherence.unchecked).toBe(1);
    expect(LAB_RISK.adherence.daysPastStop!.past).toHaveLength(0);
  });
});

describe("Rules vs results report (12 Dec 2026)", () => {
  it("one bucket per result, the four always shown, breakevens when present, then trades not graded", () => {
    const b = LAB_GRADES[0]!.buckets;
    expect(b.map((x) => [x.label, x.trades])).toEqual([
      ["Passed model · won", 4],
      ["Passed model · lost", 2],
      ["Rule break · won", 0],
      ["Rule break · lost", 2],
      ["Passed model · breakeven", 3],
      ["Not graded", 1],
    ]);
    // Every fixture trade counts once, so the buckets add up to the month (Derived line +10.57R).
    expect(b.reduce((n, x) => n + x.trades, 0)).toBe(12);
    expect(b.reduce((n, x) => n + (x.net.r ?? 0), 0)).toBeCloseTo(10.57, 2);
  });
});
