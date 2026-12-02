import { INSIGHTS, type InsightKey } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { INSIGHT_RULES, insightSentence } from "@/lib/insights/copy";
import { LAB_INSIGHTS, labInsightsOfDay, labInsightsOfTrade, SAMPLE_FACTS } from "./insights-data";
import { labRecap } from "./reports-5d";

describe("fixture month insights (fixtures.md Insights, 5E)", () => {
  it("are three Closed in parts (scale-out) and eleven Perfect days, nothing else", () => {
    // Only 18 and 19 Nov have 10 trades of history before them, and neither trips a comparison.
    expect(LAB_INSIGHTS.filter((i) => i.key === "scale-out").map((i) => i.tradeId)).toEqual(["5-nov", "12-nov", "17-nov"]);
    expect(LAB_INSIGHTS.filter((i) => i.key === "perfect-day").map((i) => i.day)).toEqual(
      ["02", "03", "05", "06", "09", "11", "12", "13", "16", "17", "18"].map((d) => `2026-11-${d}`),
    );
    expect(LAB_INSIGHTS).toHaveLength(14);
  });

  it("19 Nov (today, open) is not a perfect day; 17 Nov's trade carries its own and its day's", () => {
    expect(labInsightsOfDay(19)).toEqual([]);
    expect(labInsightsOfTrade("17-nov").map((i) => i.key)).toEqual(["scale-out", "perfect-day"]);
    expect(labInsightsOfTrade("12-oct")).toEqual([]);
  });

  it("recaps count the period's insights; the weekly edge scan prices each missed rule", () => {
    const week = labRecap("weekly-2026-11-09")!;
    expect(week.insights).toEqual([
      { key: "perfect-day", label: "Perfect day", tone: "positive", count: 4, href: null },
      { key: "scale-out", label: "Closed in parts", tone: "info", count: 1, href: null },
    ]);
    expect(week.edgeScan).not.toBeNull();
    expect(week.edgeScan!.graded).toBe(4); // 9, 11, 12, 13 Nov (no trade on the 10th)
    for (const row of week.edgeScan!.rows) expect(row.missed).toBeGreaterThan(0);
    expect(week.edgeScan!.rows.map((r) => [r.text, r.missed, r.costR === null ? null : Math.round(r.costR * 100) / 100])).toEqual([["No breakeven before target.", 1, 1.01]]);
    const first = labRecap("weekly-2026-11-02")!;
    expect(first.insights.map((i) => [i.key, i.count])).toEqual([["perfect-day", 4], ["scale-out", 1]]);
    // 2–6 Nov mixes SLQ and Traditional SMC, so each row names its model.
    expect(first.edgeScan!.rows.map((r) => [r.model, r.text, r.costR === null ? null : Math.round(r.costR * 100) / 100])).toEqual([
      ["SLQ", "Limit order.", -1.99],
      ["SLQ", "No early exit.", 1.99],
      ["SLQ", "V2: M5 manipulation after the session opens.", null],
    ]);
    expect(labRecap("monthly-2026-11-01")!.edgeScan).toBeNull();
  });
});

describe("insight wording", () => {
  const keys = Object.keys(INSIGHTS) as InsightKey[];
  it("every insight has a rule and a sentence with no missing number, privacy or not", () => {
    for (const k of keys) {
      expect(INSIGHT_RULES[k]).toBeTruthy();
      for (const privacy of [false, true]) {
        const s = insightSentence({ key: k, facts: SAMPLE_FACTS[k] }, { privacy });
        expect(s, k).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it("privacy leaves out lots and % of balance (Q49), keeps R", () => {
    expect(insightSentence({ key: "unusual-volume", facts: SAMPLE_FACTS["unusual-volume"] }, { privacy: true })).not.toMatch(/lots/);
    expect(insightSentence({ key: "high-conviction", facts: SAMPLE_FACTS["high-conviction"] }, { privacy: true })).not.toMatch(/lots/);
    expect(insightSentence({ key: "deep-in-drawdown", facts: SAMPLE_FACTS["deep-in-drawdown"] }, { privacy: true })).not.toMatch(/−1\.60%/);
    expect(insightSentence({ key: "gave-back-peak", facts: SAMPLE_FACTS["gave-back-peak"] }, { privacy: true })).toMatch(/\+1\.90R/);
  });
});
