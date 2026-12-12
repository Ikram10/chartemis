import type { GradeSnapshot } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import type { StoredReview } from "@/lib/grading/stored";
import { biasLine, closeSummary, type CloseTrade } from "./close-summary";

const rule = (id: string, text: string, result: "met" | "missed" | "na") => ({ id, text, kind: "check" as const, appliesTo: "always" as const, mistakeTag: null, result });
const snap = (r: number | null, results: Record<string, "met" | "missed" | "na">, verdict: GradeSnapshot["verdict"], discretionary = false): GradeSnapshot => ({
  schema: 1,
  gradedAt: "2026-11-19T18:00:00Z",
  outcome: r !== null && r > 0 ? "winner" : "loser",
  discretionary,
  model: { id: "m", name: "SLQ", passMark: 4 },
  groups: [
    { id: "g1", title: "Bias", graded: true, rules: [rule("r1", "DXY confirms.", results.r1 ?? "met")] },
    { id: "g2", title: "Entry", graded: true, rules: [rule("r2", "Limit order.", results.r2 ?? "met")] },
  ],
  score: { basis: "sections", passed: 2, total: 2 },
  verdict,
  riskCapPct: 1,
  riskPct: 1,
  r,
});
const review = (s: GradeSnapshot, aPlus = false): StoredReview => ({
  snapshot: s,
  verdict: s.verdict === "open" ? "ok" : s.verdict,
  aPlus,
  score: s.score,
  discretionary: s.discretionary,
  modelId: "m",
  emotion: null,
  executionStars: null,
  gradedAt: s.gradedAt,
  tags: [],
  reasons: {},
  gradedAs: { r: s.r, net: null, lots: null, closedAt: null },
});

const TRADES: CloseTrade[] = [
  { id: "a", direction: "short", r: 2 },
  { id: "b", direction: "short", r: -1.05 },
  { id: "c", direction: "long", r: -1 },
  { id: "d", direction: "long", r: 0.5 },
  { id: "e", direction: "long", r: null },
];

describe("closeSummary (audit P1-3: Close day as a summary)", () => {
  const reviews = new Map([
    ["a", review(snap(2, {}, "ok"), true)],
    ["b", review(snap(-1.05, { r2: "missed" }, "rule-break"))],
    ["c", review(snap(-1, { r2: "missed", r1: "missed" }, "rule-break"))],
    ["d", review(snap(0.5, { r1: "missed" }, "discretionary", true))],
  ]);
  const s = closeSummary(TRADES, reviews, "Bias: short below the Asia high.\nLevels: [levels]");

  it("counts within the rules over rule-following graded trades; discretionary apart", () => {
    expect(s).toMatchObject({ graded: 4, ruled: 3, within: 1, discretionary: 1, aPlus: 1 });
  });
  it("pools Discipline over today's sections, rule-following trades only (Q139, Q140)", () => {
    // a: 2/2, b: 1/2, c: 0/2 → 3 of 6.
    expect(s.discipline).toBe(50);
  });
  it("adds the rule breaks' R as graded", () => {
    expect(s.ruleBreaks).toEqual({ count: 2, netR: -2.05, withR: 2 });
  });
  it("lists missed rules most-missed first, then costliest; a discretionary miss isn't one", () => {
    expect(s.missed).toEqual([
      { text: "Limit order.", times: 2, r: -2.05 },
      { text: "DXY confirms.", times: 1, r: -1 },
    ]);
  });
  it("sets the plan's bias beside the trades by side; a trade with no R is counted, not added", () => {
    expect(s.bias).toBe("short below the Asia high.");
    expect(s.sides).toEqual([
      { side: "long", trades: 3, netR: -0.5 },
      { side: "short", trades: 2, netR: 0.95 },
    ]);
  });
  it("with nothing graded, nothing is judged", () => {
    expect(closeSummary(TRADES, new Map(), null)).toMatchObject({ graded: 0, within: 0, discipline: null, ruleBreaks: { count: 0, netR: null }, missed: [], bias: null });
  });
});

describe("biasLine", () => {
  it("reads the first Bias line, any case and separator", () => {
    expect(biasLine("Levels: 1.10\nBIAS — long above 1.1000")).toBe("long above 1.1000");
    expect(biasLine("bias: flat")).toBe("flat");
  });
  it("an unfilled blank or no bias line is no bias", () => {
    expect(biasLine("Bias: [long / short / no trade]")).toBeNull();
    expect(biasLine("Biased news day")).toBeNull();
    expect(biasLine(null)).toBeNull();
  });
});
