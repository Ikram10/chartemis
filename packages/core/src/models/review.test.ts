import { describe, expect, it } from "vitest";
import { MODEL_TEMPLATES } from "../templates";
import { allMet } from "./grade-input";
import { verdictOf } from "./grade";
import { RULES } from "../config/rules";
import { REVIEW_EMOTIONS, reviewPayload, reviewProblems } from "./review";
import { snapshotOf } from "./snapshot";

const model = MODEL_TEMPLATES[0]!;
const results = allMet(model, {}, "winner");
const snapshot = snapshotOf({ model, results, outcome: "winner", discretionary: false, gradedAt: "2026-11-27T12:00:00.000Z", riskCapPct: 1, riskPct: 1, r: 1.95, tagValue: (id) => id });
const verdict = verdictOf({ model, results, outcome: "winner", discretionary: false });
const good = reviewPayload({ tradeId: "t", discretionary: false, snapshot, verdict, aPlus: true, tagIds: ["a", "a", "b"], emotion: "Calm", seconds: 21.4 });

describe("reviewPayload", () => {
  it("takes the model, results and verdict from the snapshot; tags once each; whole seconds", () => {
    expect(good).toMatchObject({ modelId: model.id, verdict: "ok", aPlus: true, tagIds: ["a", "b"], seconds: 21 });
    // Every graded rule (no Info, nothing undecided) and nothing else.
    const graded = snapshot.groups.flatMap((g) => g.rules).filter((r) => r.kind !== "info" && r.result !== "undecided");
    expect(good.results.map((r) => r.ruleId)).toEqual(graded.map((r) => r.id));
    expect(reviewProblems(good)).toEqual([]);
  });

  it("carries execution stars, none by default (0036)", () => {
    expect(good.executionStars).toBeNull();
    const rated = reviewPayload({ tradeId: "t", discretionary: false, snapshot, verdict, aPlus: true, tagIds: [], emotion: null, executionStars: 4, seconds: null });
    expect(rated.executionStars).toBe(4);
    expect(reviewProblems(rated)).toEqual([]);
  });

  it("a discretionary trade with no model keeps no snapshot", () => {
    const p = reviewPayload({ tradeId: "t", discretionary: true, snapshot: null, verdict: "discretionary", aPlus: false, tagIds: [], emotion: null, seconds: null });
    expect(p).toMatchObject({ modelId: null, results: [] });
    expect(reviewProblems(p)).toEqual([]);
  });
});

describe("reviewProblems refuses what 0021 refuses", () => {
  const cases: [string, object, string][] = [
    ["no model, not discretionary", { modelId: null, snapshot: null }, "Pick a model, or turn on Discretionary."],
    ["open verdict", { verdict: "open" }, "A saved review has a verdict."],
    ["verdict differs", { verdict: "rule-break" }, "The verdict differs from the snapshot's."],
    ["A+ on a rule break", { aPlus: true, verdict: "rule-break", snapshot: { ...snapshot, verdict: "rule-break" } }, "Only a trade within the rules can be A+."],
    ["result differs", { results: [{ ...good.results[0]!, result: "missed" }] }, "A rule's result differs from the snapshot's."],
    ["unknown rule", { results: [{ ruleId: "nope", result: "met", reason: null }] }, "A rule's result differs from the snapshot's."],
    ["two-line reason", { results: [{ ...good.results[0]!, reason: "a\nb" }] }, "A reason is one line of up to 500 characters."],
    ["unknown emotion", { emotion: "Happy" }, "That emotion isn't one of the twelve."],
    ["stars above 5", { executionStars: 6 }, "Execution stars are a whole number from 1 to 5."],
    ["stars 0", { executionStars: 0 }, "Execution stars are a whole number from 1 to 5."],
    ["half a star", { executionStars: 3.5 }, "Execution stars are a whole number from 1 to 5."],
    ["negative seconds", { seconds: -1 }, "The time taken is out of range."],
    ["discretionary without its verdict", { discretionary: true }, "A discretionary trade's verdict is Discretionary."],
  ];
  for (const [name, change, message] of cases) {
    it(name, () => {
      expect(reviewProblems({ ...good, ...change } as never)).toContain(message);
    });
  }
});

it("the review's emotions are the twelve of RULES.emotions", () => {
  expect([...REVIEW_EMOTIONS].sort()).toEqual(Object.values(RULES.emotions.value).flat().sort());
});
