import { isAPlusScore } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { hasUnresolvedDataFlag } from "./notebook-data";
import { TRADE_PAGES } from "./trade-page-data";

const earnsLaurel = (t: (typeof TRADE_PAGES)[number]) =>
  t.grades !== null &&
  isAPlusScore({
    complete: true,
    passed: t.grades.filter((g) => g.passed).length,
    total: t.grades.length,
    hardMisses: t.autoFail !== null ? 1 : 0,
    discretionary: false,
    overRiskCap: false,
    unresolvedDataFlag: hasUnresolvedDataFlag(t),
  });

describe("the A+ laurel on the fixture trades (Q17, Q79, Q80)", () => {
  it("is earned by the seven clean 5/5 trades, including 12 Nov with its refinement note", () => {
    expect(TRADE_PAGES.filter(earnsLaurel).map((t) => t.slug).sort()).toEqual(["12-nov", "13-nov", "17-nov", "18-nov", "5-nov", "6-nov", "9-nov"]);
  });

  it("is withheld from 12 Oct: 5/5, but No stop and Data quality are unresolved", () => {
    const t = TRADE_PAGES.find((p) => p.slug === "12-oct")!;
    expect(t.grades!.every((g) => g.passed)).toBe(true);
    expect(hasUnresolvedDataFlag(t)).toBe(true);
    expect(earnsLaurel(t)).toBe(false);
  });

  it("no month trade carries an unresolved data flag", () => {
    expect(TRADE_PAGES.filter(hasUnresolvedDataFlag).map((t) => t.slug)).toEqual(["12-oct"]);
  });
});
