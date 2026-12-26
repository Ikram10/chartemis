import { describe, expect, it } from "vitest";
import type { LiveReportsBody } from "@/components/reports/live-reports-view";
import { FIXTURE_SUMMARY } from "./fixtures";
import { LAB_CALENDAR, LAB_DAY_TIME, LAB_RISK, LAB_SYMBOLS, LAB_WINS_LOSSES, labCompare, labRecap } from "./reports-5d";
import { labLiveReports } from "./reports-figures";

/** The live 5D-ii path (`lib/reports/live-5d.ts`) on the fixture month equals the approved lab figures. */
const body = <T extends LiveReportsBody["tab"]>(tab: Parameters<typeof labLiveReports>[1], want: T, params = {}, id?: string) => {
  const b = labLiveReports(params, tab, id).body;
  expect(b?.tab).toBe(want);
  return b as Extract<LiveReportsBody, { tab: T }>;
};
const totals = (sections: readonly { buckets: readonly { key: string; trades: number; net: { r: number | null } }[] }[]) => sections.map((s) => s.buckets.map((b) => [b.key, b.trades, b.net.r === null ? null : Number(b.net.r.toFixed(9))]));

describe("live bucket reports", () => {
  it("Day & time keeps what the Session and Execution window tag tabs showed: every trade once in each", () => {
    const { sections } = body("day-time", "day-time") as unknown as { sections: typeof LAB_DAY_TIME };
    expect(sections.slice(0, 3).map((s) => s.id)).toEqual(["weekday", "session", "window"]);
    for (const s of sections.slice(1, 3)) {
      expect(s.buckets.reduce((n, b) => n + b.trades, 0)).toBe(12);
      expect(s.buckets.reduce((n, b) => n + (b.net.r ?? 0), 0)).toBeCloseTo(FIXTURE_SUMMARY.netR, 1);
    }
  });

  it("Day & time and Symbols equal the lab", () => {
    expect(totals((body("day-time", "day-time") as unknown as { sections: typeof LAB_DAY_TIME }).sections)).toEqual(totals(LAB_DAY_TIME));
    expect(totals((body("symbols", "symbols") as unknown as { sections: typeof LAB_SYMBOLS }).sections)).toEqual(totals(LAB_SYMBOLS));
  });

  it("Risk reads the cap and risk % as graded: 11 checked, none above, 19 Nov not checked; no day past the stop", () => {
    const r = body("risk", "risk").risk;
    expect(r.adherence.checked).toBe(LAB_RISK.adherence.checked);
    expect(r.adherence.unchecked).toBe(1);
    expect(r.adherence.above).toBeNull();
    expect(r.adherence.daysPastStop!.past).toHaveLength(0);
    expect(totals(r.sections)).toEqual(totals(LAB_RISK.sections));
  });

  it("Wins vs losses is 5 / 3 / 4, with model names", () => {
    const w = body("wins-losses", "wins-losses").winsLosses;
    expect([w.win.trades, w.breakeven.trades, w.loss.trades]).toEqual([LAB_WINS_LOSSES.win.trades, LAB_WINS_LOSSES.breakeven.trades, LAB_WINS_LOSSES.loss.trades]);
    expect(w.win.byModel.map((s) => s.label).every((l) => ["SLQ", "Traditional SMC", "SMC 2.0"].includes(l))).toBe(true);
  });

  it("Mood & psychology has nothing recorded on the fixtures", () => {
    expect(body("psychology", "psychology").psychology.recorded).toBe(0);
  });
});

describe("live Calendar, Compare and Recaps", () => {
  it("the Calendar opens on November with the Derived line", () => {
    const v = body("calendar", "calendar").view;
    expect([v.year, v.month, v.today]).toEqual([2026, 11, 19]);
    expect(v.monthNet!.r).toBeCloseTo(LAB_CALENDAR.monthNet!.r!, 9);
    expect(v.monthNet!.r).toBeCloseTo(FIXTURE_SUMMARY.netR, 2);
    expect(v.nav!.prevMonth).toContain("month=2026-10");
  });

  it("Compare with no groups shows the prompt; with groups it equals the lab", () => {
    expect(body("compare", "compare").sides).toBeNull();
    const params = { "a.symbol": "EUR/USD", "b.symbol": "USD/CAD" };
    const live = body("compare", "compare", params).sides!;
    const lab = labCompare(params).sides!;
    expect(live.map((s) => [s.label, s.trades, s.net.r])).toEqual(lab.map((s) => [s.label, s.trades, s.net.r]));
  });

  it("Recaps: the two weekly recaps due on 19 Nov; a recap equals the lab's", () => {
    const list = body("recaps", "recaps").recaps;
    expect(list.map((r) => [r.id, r.trades, r.viewed])).toEqual([
      ["weekly-2026-11-09", 4, false],
      ["weekly-2026-11-02", 4, true],
    ]);
    for (const id of ["weekly-2026-11-02", "weekly-2026-11-09"]) {
      const live = body("recaps", "recap", {}, id).recap;
      const lab = labRecap(id)!;
      expect(live.stats.net.r).toBeCloseTo(lab.stats.net.r!, 9);
      expect(live.stats.trades).toBe(lab.stats.trades);
      expect(Math.round(live.discipline.score!)).toBe(Math.round(lab.discipline.score!));
      expect(live.fixFirst).toEqual(lab.fixFirst);
      expect(live.ruleBreaks.trades.map((t) => t.r)).toEqual(lab.ruleBreaks.trades.map((t) => t.r));
      expect(live.recurringMistakes).toEqual(lab.recurringMistakes);
    }
    expect(labLiveReports({}, "recaps", "monthly-2026-11-01").body).toBeNull();
  });
});
