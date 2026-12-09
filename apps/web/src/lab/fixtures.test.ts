import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { computeR, deriveSession, deriveWindow, isBreakeven, TZ_UK, zonedWallTimeToUtc } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { resultOf } from "@/components/result-badge";
import { formatR, roundTo } from "@/lib/format";
import {
  avgWinLossRatio,
  cumulativeR,
  FIXTURE_PROGRESS_TODAY,
  FIXTURE_SUMMARY,
  FIXTURE_TRADES,
  rByModel,
  STARTING_BALANCE,
  type FixtureTrade,
} from "./fixtures";
import { calendarDays, dailyR, dayResults, drawdownSeries, gradesFor, timePoints } from "./system-data";
import { LAB_SETTINGS } from "./trading-settings";

/**
 * The typed fixture month must reproduce the "Derived" line of docs/design/fixtures.md.
 * Totals add up the unrounded R from computeR and round only the result (Ikram, 17 Nov 2026).
 */

type Trade = (typeof FIXTURE_TRADES)[number];
const total = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const round2 = (n: number) => roundTo(n, 2);
const rOf = (filter: (t: Trade) => boolean) => round2(total(FIXTURE_TRADES.filter(filter).map((t) => t.r)));
const wins = () => FIXTURE_TRADES.filter((t) => resultOf(t.r) === "win").map((t) => t.r);
const losses = () => FIXTURE_TRADES.filter((t) => resultOf(t.r) === "loss").map((t) => t.r);
const dayOf = (t: Trade) => Number(t.day.split(" ")[0]);

describe("fixture trades (fixtures.md price table)", () => {
  it("never risks more than 1% of the balance before the trade, nor more than $1,000", () => {
    let balance = STARTING_BALANCE;
    for (const t of FIXTURE_TRADES) {
      expect(t.risk, t.day).toBeLessThanOrEqual(Math.min(1000, balance * 0.01) + 1e-9);
      balance = t.balanceAfter;
    }
  });

  it("keeps the lots and money Ikram stated for 16 and 19 Nov", () => {
    const t16 = FIXTURE_TRADES.find((t) => t.day === "16 Nov")!;
    const t19 = FIXTURE_TRADES.find((t) => t.day === "19 Nov")!;
    expect(t16.lots).toBe(10);
    expect([t19.lots, t19.commission, t19.net, t19.target, t19.closedAt]).toEqual([10, 50, 1950, 1.08225, "09:57"]);
  });

  it("each exit's lots add up to the position, and each R reproduces through computeR", () => {
    for (const t of FIXTURE_TRADES) {
      expect(round2(total(t.exits.map((e) => e.lots))), t.day).toBe(t.lots);
      const again = computeR({
        direction: t.direction === "Long" ? "long" : "short",
        entry: t.entry,
        stop: t.stop,
        lots: t.lots,
        pipSize: 0.0001,
        pipValuePerLot: t.risk / (t.stopPips * t.lots),
        grossPnl: t.gross,
        commission: t.commission,
        swap: 0,
      });
      expect(again.kind === "ok" && again.r, t.day).toBeCloseTo(t.r, 3);
    }
  });

  it("the balance runs from $100,000 to the stated end balance", () => {
    expect(round2(STARTING_BALANCE + total(FIXTURE_TRADES.map((t) => t.net)))).toBe(FIXTURE_SUMMARY.endBalance);
    expect(FIXTURE_TRADES.at(-1)!.balanceAfter).toBe(FIXTURE_SUMMARY.endBalance);
  });

  it("no Traditional SMC or SMC 2.0 trade trails its stop before the 5R partial", () => {
    for (const t of FIXTURE_TRADES.filter((x) => x.model !== "SLQ")) {
      const trailed = t.exits.findIndex((e) => e.kind === "Trailed stop");
      if (trailed >= 0) expect(t.exits.slice(0, trailed).some((e) => e.kind === "Partial at 5R"), t.day).toBe(true);
    }
  });
});

describe("fixture month totals (fixtures.md)", () => {
  it("has 12 trades netting the stated R and dollars", () => {
    expect(FIXTURE_TRADES).toHaveLength(FIXTURE_SUMMARY.trades);
    expect(rOf(() => true)).toBe(FIXTURE_SUMMARY.netR);
    expect(round2(cumulativeR().at(-1)!.cumulative)).toBe(FIXTURE_SUMMARY.netR);
    expect(round2(total(FIXTURE_TRADES.map((t) => t.net)))).toBe(FIXTURE_SUMMARY.netUsd);
  });

  it("wins, breakevens and losses at ±0.1R on the unrounded R", () => {
    const results = FIXTURE_TRADES.map((t) => resultOf(t.r));
    expect(results.filter((r) => r === "win")).toHaveLength(FIXTURE_SUMMARY.wins);
    expect(results.filter((r) => r === "breakeven")).toHaveLength(FIXTURE_SUMMARY.breakevens);
    expect(results.filter((r) => r === "loss")).toHaveLength(FIXTURE_SUMMARY.losses);
    expect(isBreakeven(FIXTURE_TRADES.find((t) => t.day === "11 Nov")!.r)).toBe(true);
  });

  it("win rate, average R, average win and average loss", () => {
    expect(Math.round((wins().length / FIXTURE_TRADES.length) * 100)).toBe(FIXTURE_SUMMARY.winRatePct);
    expect(round2(total(FIXTURE_TRADES.map((t) => t.r)) / FIXTURE_TRADES.length)).toBe(FIXTURE_SUMMARY.avgR);
    expect(round2(total(wins()) / wins().length)).toBe(FIXTURE_SUMMARY.avgWinR);
    expect(round2(total(losses()) / losses().length)).toBe(FIXTURE_SUMMARY.avgLossR);
  });

  it("profit factor = gross winning R ÷ gross losing R, breakeven trades left out", () => {
    expect(round2(total(wins()) / -total(losses()))).toBe(FIXTURE_SUMMARY.profitFactor);
  });

  it("average win ÷ average loss comes from unrounded R (2.83, not 2.99 ÷ 1.06 = 2.82)", () => {
    expect(round2(avgWinLossRatio())).toBe(2.83);
  });

  it("by model: Traditional SMC +12.01R (4), SLQ −0.32R (6), SMC 2.0 −1.13R (2)", () => {
    const shown = (model?: Parameters<typeof rByModel>[0]) => {
      const { r, trades } = rByModel(model);
      return { r: round2(r), trades };
    };
    expect(shown("Traditional SMC")).toEqual({ r: 12.01, trades: 4 });
    expect(shown("SLQ")).toEqual({ r: -0.32, trades: 6 });
    // −$62.50 − $1,062.50 on $1,000 risk = −1.125R exactly; half away from zero gives −1.13.
    expect(shown("SMC 2.0")).toEqual({ r: -1.13, trades: 2 });
    expect(shown()).toEqual({ r: FIXTURE_SUMMARY.netR, trades: FIXTURE_SUMMARY.trades });
  });

  it("weekly: 2–6 Nov +3.76R, 9–13 Nov +3.03R, 16–20 Nov +3.78R", () => {
    expect(rOf((t) => dayOf(t) <= 6)).toBe(3.76);
    expect(rOf((t) => dayOf(t) >= 9 && dayOf(t) <= 13)).toBe(3.03);
    expect(rOf((t) => dayOf(t) >= 16)).toBe(3.78);
  });

  it("3/5 or below is always marked a rule break; the only other one carries an automatic fail", () => {
    for (const trade of FIXTURE_TRADES.filter((t) => t.reviewed)) {
      if (trade.stars! <= 3) expect(trade.ruleBreak, trade.day).toBe(true);
      if (trade.ruleBreak && trade.stars! > 3) expect(trade.autoFail, trade.day).not.toBeNull();
      // Q18: an automatic fail is always a rule break, whatever the stars.
      if (trade.autoFail) expect(trade.ruleBreak, trade.day).toBe(true);
    }
  });

  it("rule breaks and their cost", () => {
    expect(FIXTURE_TRADES.filter((t) => t.ruleBreak)).toHaveLength(FIXTURE_SUMMARY.ruleBreaks);
    expect(rOf((t) => t.ruleBreak)).toBe(FIXTURE_SUMMARY.ruleBreakCostR);
  });

  it("star pass rates and the Discipline score over the 11 reviewed trades", () => {
    const reviewed = FIXTURE_TRADES.filter((t) => t.reviewed);
    expect(reviewed).toHaveLength(11);
    const rates = [1, 2, 3, 4, 5].map(
      (star) => (reviewed.filter((t) => !t.failedStars.includes(star)).length / reviewed.length) * 100,
    );
    expect(rates.map((r) => roundTo(r, 0))).toEqual([...FIXTURE_SUMMARY.starPassRatesPct]);
    // Averaged unrounded, rounded once.
    expect(roundTo(total(rates) / rates.length, 0)).toBe(FIXTURE_SUMMARY.disciplineScore);
  });

  it("the Stars column equals five minus the failed stars", () => {
    for (const trade of FIXTURE_TRADES.filter((t) => t.reviewed)) {
      expect(5 - trade.failedStars.length, trade.day).toBe(trade.stars);
      expect(gradesFor(trade)?.filter((g) => g.passed), trade.day).toHaveLength(trade.stars!);
    }
    expect(gradesFor(FIXTURE_TRADES.at(-1)!)).toBeNull();
  });

  it("every Window value is what the core derives from the open time", () => {
    for (const trade of FIXTURE_TRADES) {
      const [hour, minute] = trade.time.split(":").map(Number) as [number, number];
      const open = zonedWallTimeToUtc(2026, 11, dayOf(trade), hour, minute, TZ_UK);
      expect(deriveWindow(open, LAB_SETTINGS), trade.day).toBe(trade.window);
      expect(deriveSession(open, LAB_SETTINGS), trade.day).not.toBeNull();
    }
  });
});

describe("calendar data", () => {
  it("marks trade days and the two journaled no-trade days", () => {
    const days = calendarDays();
    expect(days[18]).toMatchObject({ trades: 1, journaled: true });
    expect(formatR(days[18]!.r!)).toBe("−1.06R");
    // Today is not journaled until the day is finished: the stated streak is 13, not 14.
    expect(days[19]).toMatchObject({ trades: 1, journaled: false });
    expect(formatR(days[19]!.r!)).toBe("+1.95R");
    expect(Object.values(days).filter((d) => d.journaled)).toHaveLength(FIXTURE_SUMMARY.journalingStreakDays);
    expect(days[4]).toEqual({ journaled: true });
    expect(days[10]).toEqual({ journaled: true });
    expect(days[7]).toBeUndefined();
  });
});

describe("chart data", () => {
  it("has one bar per traded day, summing to the month's net R", () => {
    const days = dailyR();
    expect(days).toHaveLength(12);
    expect(round2(total(days.map((d) => d.r)))).toBe(FIXTURE_SUMMARY.netR);
  });

  it("day results follow the trades", () => {
    expect(dayResults()).toEqual({
      wins: FIXTURE_SUMMARY.wins,
      breakevens: FIXTURE_SUMMARY.breakevens,
      losses: FIXTURE_SUMMARY.losses,
    });
  });

  it("drawdown is never above zero, is zero at each new peak, and reaches the stated deepest point", () => {
    const series = drawdownSeries();
    expect(series.every((p) => p.drawdown <= 0)).toBe(true);
    expect(series.at(-1)?.drawdown).toBe(0);
    expect(round2(Math.min(...series.map((p) => p.drawdown)))).toBe(FIXTURE_SUMMARY.deepestDrawdownR);
  });

  it("every trade opens inside 07:00–16:00 UK", () => {
    for (const point of timePoints()) {
      expect(point.hour, point.label).toBeGreaterThanOrEqual(7);
      expect(point.hour, point.label).toBeLessThan(16);
    }
  });
});

/** One row of the fixtures.md price table, exactly as the doc shows it. */
const usd = (n: number, sign = true) =>
  `${n < 0 ? "−" : sign && n > 0 ? "+" : ""}$${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function priceRow(t: FixtureTrade): string {
  const exits = t.exits.map((e) => `${e.price.toFixed(5)} × ${e.lots.toFixed(2)} (${e.kind}, ${e.time})`).join("; ");
  return [
    "",
    t.day,
    t.time,
    t.closedAt,
    t.pair,
    t.direction,
    t.entry.toFixed(5),
    t.stop.toFixed(5),
    t.stopPips.toFixed(1),
    t.target.toFixed(5),
    t.lots.toFixed(2),
    usd(t.risk, false),
    exits,
    usd(t.commission, false),
    usd(t.gross),
    usd(t.net),
    formatR(t.r),
    usd(t.balanceAfter, false),
    "",
  ].join(" | ").trim();
}

describe("docs/design/fixtures.md matches the code", () => {
  const doc = readFileSync(fileURLToPath(new URL("../../../../docs/design/fixtures.md", import.meta.url)), "utf8");
  const lines = doc.split(/\r?\n/);

  it("has the price-table row for every trade, exactly as built here", () => {
    for (const t of FIXTURE_TRADES) expect(lines, t.day).toContain(priceRow(t));
  });

  it("states today's Progress Tracker score as built here (4 met of 4 decided, 2 open; journal late, Q72)", () => {
    const met = FIXTURE_PROGRESS_TODAY.filter((r) => r.state === "met").length;
    const open = FIXTURE_PROGRESS_TODAY.filter((r) => r.state === "open").length;
    const decided = FIXTURE_PROGRESS_TODAY.length - open;
    expect([met, decided, open]).toEqual([4, 4, 2]);
    expect(doc).toContain(`today's score **${met} of ${decided}** (${met} met of ${decided} decided, ${open} open)`);
  });

  it("states each trade's gross pips and duration as computed here", () => {
    for (const t of FIXTURE_TRADES) {
      const pips = `${t.pips > 0.05 ? "+" : t.pips < -0.05 ? "−" : ""}${Math.abs(roundTo(t.pips, 1)).toFixed(1)}`;
      expect(lines, t.day).toContain(`| ${t.day} | ${pips} | ${t.durationMin} |`);
    }
  });

  it("shows each trade's R in the month table as computed here", () => {
    for (const t of FIXTURE_TRADES) {
      const row = lines.find((line) => line.startsWith(`| ${t.day} | ${t.time} | ${t.pair} |`));
      expect(row, t.day).toContain(`| ${formatR(t.r).slice(0, -1)}`);
    }
  });
});

describe("display rounding", () => {
  it("rounds half away from zero, whatever the binary noise", () => {
    expect(roundTo(-1.125)).toBe(-1.13);
    expect(roundTo(1.125)).toBe(1.13);
    expect(roundTo(4.225)).toBe(4.23);
    expect(roundTo(-1.05625)).toBe(-1.06);
    expect(formatR(-0.004)).toBe("0.00R");
  });
});
