import { describe, expect, it } from "vitest";
import { gradedTrades, isAPlusSnapshot } from "@/lab/next-models-data";
import { disciplineOf } from "./figures";
import { disciplineOfRatings, gradeView, ratingOf } from "./view";

const all = (["slq", "smc", "smc-2-0"] as const).flatMap((k) => gradedTrades(k));

describe("a stored grade drawn from its snapshot (fixture month)", () => {
  it("each section passes exactly as the approved fixture review; numerals I–V with five sections", () => {
    expect(all).toHaveLength(11);
    for (const { trade, snapshot } of all) {
      const v = gradeView(snapshot);
      expect(v.sectionCount, trade.day).toBe(5);
      expect(v.grades.filter((g) => !g.passed).map((g) => g.star), trade.day).toEqual([...trade.failedStars].sort());
      expect(v.grades.map((g) => g.numeral)).toEqual(["I", "II", "III", "IV", "V"].slice(0, v.grades.length));
    }
  });

  it("an automatic fail is a missed hard rule, on the fixture's days only", () => {
    for (const { trade, snapshot } of all) expect(gradeView(snapshot).automaticFail, trade.day).toBe(trade.autoFail !== null);
  });

  it("A+ on the seven fixture days; Discipline 91 across the three models", () => {
    expect(all.filter((g) => isAPlusSnapshot(g.snapshot)).map((g) => g.trade.day).sort()).toEqual(["12 Nov", "13 Nov", "17 Nov", "18 Nov", "5 Nov", "6 Nov", "9 Nov"]);
    expect(Math.round(disciplineOf(all).score!)).toBe(91);
    // The table and week cards' ratings pool the same way.
    expect(disciplineOfRatings(all.map((g) => ratingOf(gradeView(g.snapshot))))).toEqual({ score: disciplineOf(all).score, graded: 11 });
  });
});

describe("rules-audit cases (4C-ii)", () => {
  const base = all[0]!.snapshot;
  it("D1: a model graded on rules keeps its stored verdict and score; nothing is worked out again", () => {
    const rules = { ...base, groups: base.groups.map((g) => ({ ...g, graded: false })), score: { basis: "rules" as const, passed: 1, total: 3 }, verdict: "rule-break" as const };
    const v = gradeView(rules, { verdict: "rule-break", aPlus: false });
    expect(v.grades).toEqual([]);
    expect(v.stored).toEqual({ verdict: "rule-break", aPlus: false, basis: "rules", passed: 1, total: 3 });
    expect(ratingOf(v).stored.verdict).toBe("rule-break");
  });

  it("D2: a risk on the cap after float rounding is within it (core's tolerance, Q120)", () => {
    expect(gradeView({ ...base, riskPct: 1.0000000000001, riskCapPct: 1 }).overRiskCap).toBe(false);
    expect(gradeView({ ...base, riskPct: 1.01, riskCapPct: 1 }).overRiskCap).toBe(true);
  });

  it("D4: discretionary grades stay out of Discipline (Q101)", () => {
    const disc = all.map((g) => ({ snapshot: { ...g.snapshot, discretionary: true } }));
    expect(disciplineOf(disc).score).toBeNull();
    expect(disciplineOfRatings(disc.map((g) => ratingOf(gradeView(g.snapshot))))).toEqual({ score: null, graded: 0 });
  });
});
