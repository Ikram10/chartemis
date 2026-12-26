import { describe, expect, it } from "vitest";
import { formatR } from "@/lib/format";
import { pct, ratio } from "@/components/reports/stat-parts";
import { labWeekReview } from "@/lab/review-data";
import { labPeriodPack } from "@/lab/review-pack-data";
import { labRecap } from "@/lab/reports-5d";
import { labLiveTrade } from "@/lab/app-shell-trade";
import { TRADE_ROWS } from "@/lab/trades-data";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { changeParts } from "@/lib/review/week";
import { recapPack, tradePack, weekPack } from "./pack";
import { NOTE_MAX, type PackTrade, type PeriodPack } from "./period";

const trades = TRADE_ROWS.map((r) => labLiveTrade(r.slug)!);
const byDay = (day: string): LiveTrade => trades.find((t) => t.dateLabel.includes(day))!;
const MONEY = /[$£€]/;
const none: PeriodPack = { trades: [], notesRead: true };

describe("tradePack", () => {
  const t = byDay("16 Nov 2026");

  it("holds the trade page's own figures", () => {
    const text = tradePack(t, { privacy: false, note: "Waited for the sweep.\nEntered late." });
    expect(text).toContain("EUR/USD");
    expect(text).toContain(`Net result: ${formatR(t.r!)}`);
    expect(text).toContain(`Stop loss: ${t.stop!.toFixed(t.priceDigits)}`);
    expect(text).toContain(`Verdict: `);
    expect(text).toContain("> Waited for the sweep.\n> Entered late.");
    expect(text).toMatch(MONEY);
  });

  it("names every missed rule with your reason", () => {
    const missed = trades.find((x) => x.grade?.view?.missed.length)!;
    const rule = missed.grade!.view!.missed[0]!;
    const withReason: LiveTrade = { ...missed, grade: { ...missed.grade!, view: { ...missed.grade!.view!, missed: [{ ...rule, reason: "I chased it" }] } } };
    expect(tradePack(withReason, { privacy: false, note: null })).toMatch(new RegExp(`- .*${rule.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*My reason: I chased it`));
  });

  it("leaves out money, size and the note in privacy mode, and says so", () => {
    const text = tradePack(t, { privacy: true, note: "Lost $400 yesterday." });
    expect(text).not.toMatch(MONEY);
    expect(text).not.toContain("Lost");
    expect(text).not.toMatch(/Size:/);
    expect(text).toContain("Privacy mode is on");
    expect(text).toContain(formatR(t.r!));
  });

  it("never gives a trade with no stop an R", () => {
    const text = tradePack({ ...t, r: null, risk: null, plannedR: null, stop: null, rStatus: "no-stop" }, { privacy: false, note: null });
    expect(text).toContain("Net result: no R (no stop)");
    expect(text).not.toMatch(/0\.00R/);
  });

  it("says when it isn't graded, its grade can't be read, or its note can't be read", () => {
    expect(tradePack({ ...t, grade: null }, { privacy: false, note: null })).toContain("Not graded yet");
    expect(tradePack({ ...t, grade: null, gradeUnread: true }, { privacy: false, note: null })).toContain("couldn't be read");
    expect(tradePack(t, { privacy: false, note: null, noteUnread: true })).toContain("My note couldn't be read");
  });

  it("says a missed trade was never taken, and names a backtest", () => {
    expect(tradePack({ ...t, tradeType: "missed", net: null, r: null, rStatus: "missed", grade: null }, { privacy: false, note: null })).toContain("not taken");
    expect(tradePack({ ...t, backtestSessionId: "x" }, { privacy: false, note: null })).toContain("backtest");
  });

  it("asks about the plan, not the execution, on a missed trade", () => {
    const missed = tradePack({ ...t, tradeType: "missed", net: null, r: null, rStatus: "missed", grade: null }, { privacy: false, note: null });
    expect(missed).not.toContain("Where did I follow my rules");
    expect(missed).toContain("Does this plan fit");
  });

  it("names a sample trade", () => {
    expect(tradePack({ ...t, tradeType: "sample" }, { privacy: false, note: null })).toContain("sample trade");
  });

  it("leaves your typed reasons out in privacy mode, and keeps the missed rule", () => {
    const missed = trades.find((x) => x.grade?.view?.missed.length)!;
    const rule = { ...missed.grade!.view!.missed[0]!, reason: "I risked £900" };
    const text = tradePack({ ...missed, grade: { ...missed.grade!, view: { ...missed.grade!.view!, missed: [rule] } } }, { privacy: true, note: null });
    expect(text).toContain(rule.text);
    expect(text).not.toContain("900");
  });

  it("names both causes of a rule break, and warns on a discretionary trade above the cap", () => {
    const g = t.grade!;
    const view = { ...g.view!, automaticFail: true, overRiskCap: true };
    expect(tradePack({ ...t, grade: { ...g, verdict: "rule-break", view } }, { privacy: false, note: null })).toContain("Rule break (hard rule missed, risk above the cap)");
    expect(tradePack({ ...t, grade: { ...g, verdict: "discretionary", view: { ...view, automaticFail: false } } }, { privacy: false, note: null })).toContain("Risk was above my cap");
  });

  it("leaves the account's name out", () => {
    expect(tradePack(t, { privacy: false, note: null })).not.toContain(t.accountName);
  });
});

describe("weekPack", () => {
  const v = labWeekReview("2026-11-09")!;
  const pack = labPeriodPack("2026-11-09", "2026-11-13");
  const text = weekPack(v, v.saved, pack, { privacy: false });

  it("holds the week's figures as the page shows them", () => {
    expect(text).toContain(`Trades: ${v.figures.trades}`);
    expect(text).toContain(`Net: ${formatR(v.figures.net!.r!)}`);
    expect(text).toContain(`Discipline score: ${Math.round(v.figures.discipline.score!)} (${v.figures.discipline.graded} graded`);
    for (const r of v.missedRules) {
      expect(text).toContain(r.text);
      expect(text).toContain(`cost ${formatR(r.costR!)}`);
    }
    expect(text).toContain(v.saved!.keep);
  });

  it("holds the week's results, change and insights as the page shows them", () => {
    const r = v.results!;
    expect(text).toContain(`Win rate: ${pct(r.winRatePct)}`);
    expect(text).toContain(`Profit factor: ${ratio(r.profitFactor)}`);
    expect(text).toContain(`Expectancy: ${formatR(r.expectancyR!)} over ${r.expectancyTrades}`);
    for (const m of r.byModel) expect(text).toContain(`${m.name}: ${pct(m.winRatePct)} won`);
    expect(v.change).not.toBeNull();
    expect(text).toContain("## Since the week before");
    for (const c of changeParts(v.change!)) expect(text).toContain(`- ${c.name}: ${c.change}, was ${c.was}`);
    expect(v.insights.length).toBeGreaterThan(0);
    for (const i of v.insights) expect(text).toContain(`- ${i.label}: ${i.count}`);
  });

  it("lists each trade once, with its R, and the trades add up to the week", () => {
    expect(pack.trades).toHaveLength(v.figures.trades);
    expect(text.match(/^### \d+\. /gm)).toHaveLength(v.figures.trades);
    expect(formatR(pack.trades.reduce((n, t) => n + (t.r ?? 0), 0))).toBe(formatR(v.figures.net!.r!));
  });

  it("holds no money at all, and no notes in privacy mode", () => {
    const noted: PeriodPack = { ...pack, trades: pack.trades.map((t) => ({ ...t, note: "Private words" })) };
    expect(weekPack(v, v.saved, noted, { privacy: false })).toContain("Private words");
    const hidden = weekPack(v, v.saved, noted, { privacy: true });
    expect(hidden).not.toContain("Private words");
    expect(hidden).toContain("Privacy mode is on");
    expect(text).not.toMatch(MONEY);
  });

  it("leaves your written review out in privacy mode", () => {
    const saved = { ...v.saved!, keep: "Banked £900" };
    expect(weekPack(v, saved, pack, { privacy: false })).toContain("Banked £900");
    expect(weekPack(v, saved, pack, { privacy: true })).not.toContain("900");
  });

  it("follows the server when it held your words back, though this tab isn't private", () => {
    expect(weekPack(v, v.saved, { ...pack, hidden: true }, { privacy: false })).toContain("Privacy mode is on");
  });

  it("never reads a missed rule that did better as harmless, and a rounded zero as a cost", () => {
    const row = v.missedRules[0]!;
    const of = (costR: number) => weekPack({ ...v, missedRules: [{ ...row, costR }], missedNoCost: [] }, null, none, { privacy: false });
    expect(of(1.01)).toMatch(/outperformed when missed.*Execution is graded separately from outcome/);
    expect(of(1.01)).not.toContain("cost nothing");
    expect(of(-0.004)).toContain("same as when kept");
    expect(of(-0.004)).not.toMatch(/cost [−-]?0\.00R/);
  });

  it("marks breakeven days", () => {
    const text = weekPack({ ...v, days: v.days.map((d, i) => (i === 0 ? { ...d, trades: 1, r: -0.04, result: "breakeven" as const } : d)) }, null, none, { privacy: false });
    expect(text).toMatch(/−0\.04R \(breakeven\)/);
  });

  it("reads a quiet week and an unsaved review without figures that aren't there", () => {
    const quiet = weekPack(labWeekReview("2026-10-26")!, null, none, { privacy: false });
    expect(quiet).toContain("No trades this week");
    expect(quiet).toContain("Nothing saved yet");
    expect(quiet).not.toMatch(/\bnull\b|undefined|NaN/);
  });

  it("says how many trades aren't graded and which have no R", () => {
    const partial = weekPack({ ...v, ungradedCount: 2, tradesWithoutR: 1 }, null, none, { privacy: false });
    expect(partial).toContain("2 not graded yet");
    expect(partial).toContain("1 has no R");
  });

  it("leaves the journal out when it couldn't be read", () => {
    const unread = weekPack({ ...v, figures: { ...v.figures, journalRead: false } }, null, none, { privacy: false });
    expect(unread).toContain("My journal couldn't be read");
    expect(unread).not.toContain("Journaled days");
  });
});

describe("recapPack", () => {
  const r = labRecap("monthly-2026-11-01")!;

  it("holds the recap's figures as the page shows them", () => {
    const text = recapPack(r, labPeriodPack("2026-11-01", "2026-11-30"), { privacy: false, currency: "USD" });
    expect(text).toContain(`Trades: ${r.stats.trades}`);
    expect(text).toContain(`Win rate: ${pct(r.stats.winRatePct)}`);
    expect(text).toContain(`Profit factor: ${ratio(r.stats.profitFactor)}`);
    expect(text).toContain(`Expectancy: ${formatR(r.stats.expectancyR!)} over ${r.stats.expectancyTrades}`);
    for (const m of r.byModel) expect(text).toContain(`${m.name}: ${pct(m.winRatePct)} won, average ${m.avgR === null ? "no R" : formatR(m.avgR)}, ${m.trades} trade`);
    expect(text).toMatch(MONEY);
    expect(text).not.toContain(r.accountLabel);
  });

  it("marks figures from fewer than 10 trades as a low sample", () => {
    const small = r.byModel.find((m) => m.trades < 10)!;
    expect(recapPack(r, none, { privacy: false, currency: null })).toMatch(new RegExp(`${small.name}: .*low sample`));
  });

  it("says when mistakes outperformed clean trades, never as a gain", () => {
    const text = recapPack({ ...r, fixFirst: { kind: "none", outperformed: [{ value: "market chased", trades: 2 }], cleanTrades: 8, cleanAvgR: 1.2 } }, none, { privacy: false, currency: null });
    expect(text).toMatch(/Market chased: outperformed clean trades \(2 trades, low sample.*Execution is graded separately from outcome/);
  });

  it("holds no money in privacy mode or with mixed currencies", () => {
    expect(recapPack(r, none, { privacy: true, currency: "USD" })).not.toMatch(MONEY);
    expect(recapPack(r, none, { privacy: false, currency: null })).not.toMatch(MONEY);
  });
});

describe("a period's trades", () => {
  const one = (patch: Partial<PackTrade>): PeriodPack => ({ notesRead: true, trades: [{ title: "9 Nov · EUR/USD short", r: 1, discretionary: false, grade: null, context: null, note: null, ...patch }] });
  const v = labWeekReview("2026-11-09")!;

  it("cuts a very long note and says so", () => {
    const text = weekPack(v, null, one({ note: "a".repeat(NOTE_MAX + 50) }), { privacy: false });
    expect(text).toContain("(note cut here)");
    expect(text).not.toContain("a".repeat(NOTE_MAX + 1));
  });

  it("marks a trade inside its account's breakeven band", () => {
    expect(weekPack(v, null, one({ r: -0.06 }), { privacy: false })).toContain("Result: −0.06R (breakeven)");
    expect(weekPack(v, null, one({ r: 0.15, breakevenR: 0.2 }), { privacy: false })).toContain("Result: +0.15R (breakeven)");
    expect(weekPack(v, null, one({ r: 0.15 }), { privacy: false })).not.toContain("0.15R (breakeven)");
  });

  it("says no R, never 0R, for a trade without one", () => {
    expect(weekPack(v, null, one({ r: null }), { privacy: false })).toContain("Result: no R");
  });

  it("says when the notes couldn't be read", () => {
    expect(weekPack(v, null, { ...one({}), notesRead: false }, { privacy: false })).toContain("My notes couldn't be read");
  });
});
