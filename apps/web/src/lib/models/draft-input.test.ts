import { defaultStrategyContent } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { LIMITS, parseNote, parseStrategyContent } from "./draft-input";

const slq = defaultStrategyContent("slq");
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown;

describe("parseStrategyContent", () => {
  it("rebuilds a valid draft, trimming text", () => {
    const input = json({ ...slq, checklist: [{ title: " Entry ", rules: [{ title: " Limit order ", scope: "loser" }] }] });
    expect(parseStrategyContent(input, "slq")).toEqual({ ...slq, checklist: [{ title: "Entry", rules: [{ title: "Limit order", scope: "loser" }] }] });
  });

  it("refuses another model's draft, a missing star, an unknown fail or scope, and extra length", () => {
    expect(parseStrategyContent(json(slq), "smc")).toBeNull();
    const { 3: _drop, ...four } = slq.criteria;
    void _drop;
    expect(parseStrategyContent(json({ ...slq, criteria: four }), "slq")).toBeNull();
    expect(parseStrategyContent(json({ ...slq, automaticFails: [{ key: "made-up", label: "x", mistakeTag: "y" }] }), "slq")).toBeNull();
    expect(parseStrategyContent(json({ ...slq, checklist: [{ title: "A", rules: [{ title: "B", scope: "sometimes" }] }] }), "slq")).toBeNull();
    expect(parseStrategyContent(json({ ...slq, criteria: { ...slq.criteria, 1: "x".repeat(LIMITS.criterion + 1) } }), "slq")).toBeNull();
    expect(parseStrategyContent(json({ ...slq, checklist: Array.from({ length: LIMITS.groups + 1 }, (_, i) => ({ title: `G${i}`, rules: [] })) }), "slq")).toBeNull();
    expect(parseStrategyContent("not a draft", "slq")).toBeNull();
    expect(parseStrategyContent(json({ ...slq, automaticFails: "all" }), "slq")).toBeNull();
  });
});

describe("parseNote", () => {
  it("needs some text, within the column limit", () => {
    expect(parseNote("  Star II reworded.  ")).toBe("Star II reworded.");
    expect(parseNote("   ")).toBeNull();
    expect(parseNote(42)).toBeNull();
    expect(parseNote("x".repeat(LIMITS.note + 1))).toBeNull();
  });
});
