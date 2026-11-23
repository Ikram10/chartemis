import { describe, expect, it } from "vitest";
import { roundTo } from "@/lib/format";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { dayCurve, disciplineScore, periodStats, tableRows, TRADE_ROWS, tradingDays, tradingWeeks } from "./trades-data";

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

describe("Trades page data", () => {
  it("day nets add up to the month (fixtures.md Derived line)", () => {
    const days = tradingDays();
    expect(roundTo(sum(days.map((d) => d.stats.net.r)), 2)).toBe(FIXTURE_SUMMARY.netR);
    expect(roundTo(sum(days.map((d) => d.stats.net.usd)), 2)).toBe(FIXTURE_SUMMARY.netUsd);
  });

  it("week nets and W / BE / L add up to the month", () => {
    const weeks = tradingWeeks();
    expect(roundTo(sum(weeks.map((w) => w.stats.net.r)), 2)).toBe(FIXTURE_SUMMARY.netR);
    expect(sum(weeks.map((w) => w.stats.wins))).toBe(FIXTURE_SUMMARY.wins);
    expect(sum(weeks.map((w) => w.stats.breakevens))).toBe(FIXTURE_SUMMARY.breakevens);
    expect(sum(weeks.map((w) => w.stats.losses))).toBe(FIXTURE_SUMMARY.losses);
    expect(sum(weeks.map((w) => w.stats.trades))).toBe(FIXTURE_SUMMARY.trades);
  });

  it("each week's net matches fixtures.md (16 Nov +3.78R, 9 Nov +3.03R, 2 Nov +3.76R)", () => {
    expect(tradingWeeks().map((w) => roundTo(w.stats.net.r, 2))).toEqual([3.78, 3.03, 3.76]);
  });

  it("the month's period stats match fixtures.md (win rate 42%, PF 3.54 with breakevens left out)", () => {
    const month = periodStats(FIXTURE_TRADES);
    expect(Math.round(month.winRatePct)).toBe(FIXTURE_SUMMARY.winRatePct);
    expect(roundTo(month.profitFactor!, 2)).toBe(FIXTURE_SUMMARY.profitFactor);
  });

  it("weeks start on Monday, newest first, and show Monday to Friday only", () => {
    const weeks = tradingWeeks();
    expect(weeks.map((w) => w.monday)).toEqual([16, 9, 2]);
    for (const w of weeks) {
      expect(w.days.map((d) => d.short)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"]);
      expect(new Date(Date.UTC(2026, 10, w.monday)).getUTCDay()).toBe(1);
    }
    expect(weeks[2]!.label).toBe("2 – 6 Nov 2026");
  });

  it("a week day without trades has no net; a traded day sums its trades", () => {
    const week2 = tradingWeeks().find((w) => w.monday === 2)!;
    const wed = week2.days.find((d) => d.short === "Wed")!;
    expect(wed).toMatchObject({ trades: 0, r: null, net: null });
    const mon = week2.days.find((d) => d.short === "Mon")!;
    expect(mon.trades).toBe(1);
    expect(mon.r).toBe(FIXTURE_TRADES[0]!.r);
  });

  it("day curve: first point is minus the costs, last point is the day's net", () => {
    for (const day of tradingDays()) {
      const first = day.curve[0]!;
      const last = day.curve.at(-1)!;
      expect(first.usd).toBeCloseTo(-day.rows[0]!.fixture.commission, 6);
      expect(last.usd).toBeCloseTo(day.stats.net.usd, 6);
      expect(last.r).toBeCloseTo(day.stats.net.r, 6);
    }
  });

  it("a curve over two trades offsets the second by the first's net", () => {
    const [a, b] = TRADE_ROWS;
    const curve = dayCurve([a!, b!]);
    const secondStart = curve[a!.page.running.length]!;
    expect(secondStart.usd).toBeCloseTo(a!.fixture.net - b!.fixture.commission, 6);
    expect(curve.at(-1)!.r).toBeCloseTo(a!.fixture.r + b!.fixture.r, 6);
  });

  it("the Discipline score reproduces the month (pass rates 100/82/100/91/82, score 91)", () => {
    const month = disciplineScore(FIXTURE_TRADES);
    expect(month.reviewed).toBe(11);
    expect(month.starPassRatesPct.map((r) => Math.round(r))).toEqual([...FIXTURE_SUMMARY.starPassRatesPct]);
    expect(Math.round(month.score!)).toBe(FIXTURE_SUMMARY.disciplineScore);
  });

  it("week of 16 Nov: 3 reviewed (19 Nov is not), star II failed once, score 93.3", () => {
    const week = tradingWeeks().find((w) => w.monday === 16)!;
    expect(week.discipline.reviewed).toBe(3);
    // Stars passed: 16 Nov 4 (II failed), 17 Nov 5, 18 Nov 5 → 14 of 15.
    expect(week.discipline.score).toBeCloseTo((14 / 15) * 100, 9);
  });

  it("a period with no reviewed trade has no Discipline score", () => {
    const today = FIXTURE_TRADES.filter((t) => !t.reviewed);
    expect(disciplineScore(today)).toMatchObject({ score: null, reviewed: 0 });
  });

  it("profit factor is null without a loss, and 0 without a win", () => {
    const win = FIXTURE_TRADES.find((t) => t.r > 0.1)!;
    const loss = FIXTURE_TRADES.find((t) => t.r < -0.1)!;
    expect(periodStats([win]).profitFactor).toBeNull();
    expect(periodStats([loss]).profitFactor).toBe(0);
  });

  it("the table lists every fixture trade, newest first", () => {
    const rows = tableRows();
    expect(rows).toHaveLength(12);
    expect(rows[0]!.fixture.day).toBe("19 Nov");
    expect(rows.at(-1)!.fixture.day).toBe("2 Nov");
  });
});
