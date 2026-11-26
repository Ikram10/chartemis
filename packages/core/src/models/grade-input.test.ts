import { describe, expect, it } from "vitest";
import { allMet, cycleResult, NO_OUTCOME, NO_OUTCOME_SCOPED, gradable, saveProblems, suggestModel, verdictOf, waitsForOutcome, type ModelRule, type TradingModel } from ".";

const rule = (id: string, extra: Partial<ModelRule> = {}): ModelRule => ({ id, text: `Rule ${id}`, kind: "check", appliesTo: "always", mistakeTagId: null, archived: false, ...extra });

const MODEL: TradingModel = {
  id: "m",
  name: "Test",
  description: "",
  passMark: 0.5,
  minR: null,
  archived: false,
  groups: [
    { id: "a", title: "A", graded: true, archived: false, rules: [rule("a1"), rule("a2", { kind: "hard" }), rule("a3", { kind: "info" })] },
    { id: "b", title: "B", graded: true, archived: false, rules: [rule("b1", { appliesTo: "winner" }), rule("b2", { appliesTo: "loser" })] },
    { id: "z", title: "Old", graded: true, archived: true, rules: [rule("z1")] },
  ],
};
const R = (id: string) => MODEL.groups.flatMap((g) => g.rules).find((r) => r.id === id)!;

describe("cycleResult", () => {
  it("a Check goes undecided → Met → Missed → N/A → Met", () => {
    expect(cycleResult(R("a1"), undefined)).toBe("met");
    expect(cycleResult(R("a1"), "met")).toBe("missed");
    expect(cycleResult(R("a1"), "missed")).toBe("na");
    expect(cycleResult(R("a1"), "na")).toBe("met");
  });
  it("a Hard rule never reaches N/A; an Info rule isn't graded", () => {
    expect(cycleResult(R("a2"), "missed")).toBe("met");
    expect(cycleResult(R("a3"), undefined)).toBeNull();
  });
});

describe("allMet and the outcome", () => {
  it("marks every applicable undecided rule Met, keeps decided ones, skips Info and other outcomes", () => {
    expect(allMet(MODEL, { a1: "missed" }, "winner")).toEqual({ a1: "missed", a2: "met", b1: "met" });
  });
  it("with no R yet, rules scoped to a result wait and are left alone", () => {
    expect(allMet(MODEL, {}, null)).toEqual({ a1: "met", a2: "met" });
    expect(waitsForOutcome(R("b1"), null)).toBe(true);
    expect(waitsForOutcome(R("a1"), null)).toBe(false);
    expect(gradable(R("b2"), "winner", {})).toBe(false);
    expect(gradable(R("a1"), "winner", { a1: "na" })).toBe(true);
  });
  it("archived groups are never graded", () => {
    expect(allMet(MODEL, {}, "loser")).not.toHaveProperty("z1");
  });
});

describe("saveProblems", () => {
  it("nothing stops a complete grade", () => {
    expect(saveProblems({ model: MODEL, results: allMet(MODEL, {}, "winner"), reasons: {}, outcome: "winner" })).toEqual([]);
  });
  it("counts undecided rules", () => {
    expect(saveProblems({ model: MODEL, results: { a1: "met" }, reasons: {}, outcome: "winner" })).toEqual(["2 rules still to grade."]);
    expect(saveProblems({ model: MODEL, results: { a1: "met", a2: "met" }, reasons: {}, outcome: "winner" })).toEqual(["1 rule still to grade."]);
  });
  it("a missed Hard rule needs a reason; a missed Check doesn't", () => {
    const results = { a1: "missed", a2: "missed", b1: "met" } as const;
    expect(saveProblems({ model: MODEL, results, reasons: {}, outcome: "winner" })).toEqual(['Give a reason for the missed hard rule "Rule a2".']);
    expect(saveProblems({ model: MODEL, results, reasons: { a2: "  " }, outcome: "winner" })).toHaveLength(1);
    expect(saveProblems({ model: MODEL, results, reasons: { a2: "Entered before the sweep" }, outcome: "winner" })).toEqual([]);
  });
  it("with no R, the result-scoped rules block the save", () => {
    expect(saveProblems({ model: MODEL, results: allMet(MODEL, {}, null), reasons: {}, outcome: null })).toEqual([NO_OUTCOME_SCOPED]);
    const plain = { ...MODEL, groups: [MODEL.groups[0]!] };
    expect(saveProblems({ model: plain, results: allMet(plain, {}, null), reasons: {}, outcome: null })).toEqual([NO_OUTCOME]);
  });
  it("N/A on a Hard rule and tag problems are passed on", () => {
    const p = saveProblems({ model: MODEL, results: { a1: "met", a2: "na", b1: "met" }, reasons: {}, outcome: "winner", tagProblems: ["Pick one setup."] });
    expect(p).toContain('"Rule a2" is a hard rule, so it can\'t be marked not applicable.');
    expect(p).toContain("Pick one setup.");
  });
  it("a discretionary grade still records the misses, with the verdict Discretionary", () => {
    expect(verdictOf({ model: MODEL, results: { a1: "missed", a2: "missed", b1: "met" }, outcome: "winner", discretionary: true })).toBe("discretionary");
  });
});

describe("suggestModel", () => {
  const h = (pair: string, session: string | null, modelId: string | null, gradedAt: string) => ({ pair, session, modelId, gradedAt });
  it("prefers the latest graded trade on the same pair and session", () => {
    const history = [h("EURUSD", "london", "slq", "2026-11-17T10:00:00Z"), h("EURUSD", "new-york", "smc", "2026-11-18T15:00:00Z"), h("EURUSD", "london", "smc-2", "2026-11-12T10:00:00Z")];
    expect(suggestModel(history, { pair: "EURUSD", session: "london" })).toBe("slq");
  });
  it("falls back to the latest graded trade, skips trades with no model, else none", () => {
    const history = [h("USDCAD", "london", "smc", "2026-11-10T10:00:00Z"), h("USDCAD", "london", null, "2026-11-18T10:00:00Z")];
    expect(suggestModel(history, { pair: "EURUSD", session: "london" })).toBe("smc");
    expect(suggestModel([], { pair: "EURUSD", session: null })).toBeNull();
  });
});
