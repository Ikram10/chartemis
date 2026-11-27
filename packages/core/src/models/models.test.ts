import { describe, expect, it } from "vitest";
import { MODEL_TEMPLATES, TAG_LIBRARY_TEMPLATE, modelTemplate, tagId } from "../templates";
import {
  applyOp,
  applyOps,
  isAPlusScore,
  checkTags,
  gradeScore,
  invertOp,
  isAPlusGrade,
  isOverRiskCap,
  meetsPassMark,
  riskPctOf,
  missedRuleTags,
  modelProblems,
  oneLine,
  LINE_BREAK,
  resultProblems,
  snapshotOf,
  tagsForTrade,
  verdictOf,
  type ModelOp,
  type ModelRule,
  type RuleResults,
  type TradingModel,
} from ".";

const rule = (id: string, extra: Partial<ModelRule> = {}): ModelRule => ({
  id,
  text: `Rule ${id}`,
  kind: "check",
  appliesTo: "always",
  mistakeTagId: null,
  archived: false,
  ...extra,
});

/** Two graded sections and one ungraded group. */
const MODEL: TradingModel = {
  id: "m",
  name: "Test model",
  description: "",
  passMark: 0.5,
  minR: 2,
  archived: false,
  groups: [
    { id: "a", title: "A", graded: true, archived: false, rules: [rule("a1"), rule("a2", { kind: "hard", mistakeTagId: "t-hard" }), rule("a3", { kind: "info" })] },
    { id: "b", title: "B", graded: true, archived: false, rules: [rule("b1", { appliesTo: "winner" }), rule("b2", { appliesTo: "loser", mistakeTagId: "t-loser" })] },
    { id: "c", title: "C", graded: false, archived: false, rules: [rule("c1")] },
  ],
};
const allMet = (m: TradingModel): Record<string, "met"> =>
  Object.fromEntries(m.groups.flatMap((g) => g.rules).map((r) => [r.id, "met" as const]));

describe("gradeScore", () => {
  it("counts graded sections that have an applicable rule; Info and other outcomes don't count", () => {
    const s = gradeScore(MODEL, allMet(MODEL), "winner");
    expect(s).toMatchObject({ basis: "sections", passed: 2, total: 2, complete: true, hardMisses: [] });
  });

  it("a section with only rules for another outcome is left out", () => {
    const model = { ...MODEL, groups: [MODEL.groups[0]!, { ...MODEL.groups[1]!, rules: [rule("b1", { appliesTo: "winner" })] }] };
    const s = gradeScore(model, allMet(model), "breakeven");
    expect(s.total).toBe(1);
    expect(s.sections.map((x) => x.status)).toEqual(["passed", "none"]);
  });

  it("a missed rule fails its section even while another is undecided", () => {
    const s = gradeScore(MODEL, { a1: "missed", b1: "met" }, "winner");
    expect(s.sections.map((x) => x.status)).toEqual(["failed", "passed"]);
    expect(s.complete).toBe(false);
  });

  it("'na' takes a rule out of the score", () => {
    const model = { ...MODEL, groups: MODEL.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => r.kind !== "hard") })) };
    const s = gradeScore(model, { ...allMet(model), a1: "na" }, "winner");
    expect(s.sections.map((x) => x.status)).toEqual(["none", "passed"]);
    expect(s.total).toBe(1);
  });

  it("with no graded section, scores applicable rules", () => {
    const model = { ...MODEL, groups: MODEL.groups.map((g) => ({ ...g, graded: false })) };
    const s = gradeScore(model, { ...allMet(model), c1: "missed" }, "loser");
    expect(s).toMatchObject({ basis: "rules", passed: 3, total: 4 });
  });

  it("archived groups and rules are not graded", () => {
    const model = applyOps(MODEL, [
      { op: "rule.archive", id: "a1" },
      { op: "group.archive", id: "b" },
    ]);
    expect(gradeScore(model, { a2: "met", c1: "met" }, "winner")).toMatchObject({ passed: 1, total: 1, complete: true });
  });
});

describe("verdictOf, pass mark and A+", () => {
  const input = (results: RuleResults, discretionary = false) => ({ model: MODEL, results, outcome: "winner" as const, discretionary });

  it("a missed hard rule is a rule break whatever the score", () => {
    expect(verdictOf(input({ ...allMet(MODEL), a2: "missed" }))).toBe("rule-break");
  });

  it("below the pass mark is a rule break; at it is ok", () => {
    const strict = { ...MODEL, passMark: 1 };
    expect(verdictOf({ ...input({ ...allMet(MODEL), b1: "missed" }), model: strict })).toBe("rule-break");
    expect(verdictOf(input({ ...allMet(MODEL), b1: "missed" }))).toBe("ok");
  });

  it("4 of 5 meets 0.8 exactly and 3 of 5 does not", () => {
    expect(meetsPassMark({ passed: 4, total: 5 }, 0.8)).toBe(true);
    expect(meetsPassMark({ passed: 3, total: 5 }, 0.8)).toBe(false);
    expect(meetsPassMark({ passed: 0, total: 0 }, 0.8)).toBe(true);
    expect(meetsPassMark({ passed: 1, total: 5 }, null)).toBe(true);
  });

  it("a hard rule can't be marked not applicable: it stays undecided (audit_rubric §1)", () => {
    const results = { ...allMet(MODEL), a2: "na" as const };
    expect(verdictOf(input(results))).toBe("open");
    expect(resultProblems(MODEL, results)).toEqual([`"Rule a2" is a hard rule, so it can't be marked not applicable.`]);
    expect(resultProblems(MODEL, { ...allMet(MODEL), a1: "na" })).toEqual([]);
  });

  it("a model with nothing to grade is open, not ok", () => {
    const empty = { ...MODEL, groups: [] };
    expect(verdictOf({ model: empty, results: {}, outcome: "winner", discretionary: false })).toBe("open");
  });

  it("an undecided rule leaves the verdict open, unless a hard rule is already missed", () => {
    expect(verdictOf(input({ a1: "met" }))).toBe("open");
    expect(verdictOf(input({ a2: "missed" }))).toBe("rule-break");
  });

  it("a discretionary trade is 'discretionary', never 'rule break' (Q101)", () => {
    expect(verdictOf(input({ ...allMet(MODEL), a2: "missed" }, true))).toBe("discretionary");
  });

  it("A+ needs every applicable section met, no data flag and no discretion", () => {
    const base = { ...input(allMet(MODEL)), unresolvedDataFlag: false };
    expect(isAPlusGrade(base)).toBe(true);
    expect(isAPlusGrade({ ...base, unresolvedDataFlag: true })).toBe(false);
    expect(isAPlusGrade({ ...base, discretionary: true })).toBe(false);
    expect(isAPlusGrade({ ...base, results: { ...allMet(MODEL), b1: "missed" } })).toBe(false);
  });

  it("missed rules add their Mistakes tags once, in rule order, only when they apply", () => {
    expect(missedRuleTags(MODEL, { a2: "missed", b2: "missed" }, "loser")).toEqual(["t-hard", "t-loser"]);
    expect(missedRuleTags(MODEL, { a2: "missed", b2: "missed" }, "winner")).toEqual(["t-hard"]);
  });
});

describe("applyOp and invertOp", () => {
  const ops: readonly ModelOp[] = [
    { op: "model.update", fields: { name: "Renamed", passMark: null } },
    { op: "group.update", id: "a", fields: { title: "A2", graded: false } },
    { op: "group.move", id: "c", beforeId: "a" },
    { op: "group.archive", id: "b" },
    { op: "rule.update", id: "a1", fields: { text: "Reworded", kind: "hard", detail: "More" } },
    { op: "rule.move", id: "a3", groupId: "c", beforeId: "c1" },
    { op: "rule.move", id: "c1", groupId: "a", beforeId: null },
    { op: "rule.archive", id: "b2" },
  ];

  for (const op of ops) {
    it(`${op.op} undoes exactly`, () => {
      const after = applyOp(MODEL, op);
      expect(after).not.toEqual(MODEL);
      expect(applyOp(after, invertOp(MODEL, op))).toEqual(MODEL);
    });
  }

  it("a run of edits undoes back to the start, in reverse", () => {
    let model = MODEL;
    const undo: ModelOp[] = [];
    for (const op of ops) {
      undo.unshift(invertOp(model, op));
      model = applyOp(model, op);
    }
    expect(applyOps(model, undo)).toEqual(MODEL);
  });

  it("creates are idempotent and Undo of a create archives it", () => {
    const create: ModelOp = { op: "rule.create", id: "n1", groupId: "a", beforeId: "a2", rule: { text: "New", kind: "check", appliesTo: "always", mistakeTagId: null } };
    const once = applyOp(MODEL, create);
    expect(applyOp(once, create)).toEqual(once);
    expect(once.groups[0]!.rules.map((r) => r.id)).toEqual(["a1", "n1", "a2", "a3"]);
    const undone = applyOp(once, invertOp(MODEL, create));
    expect(undone.groups[0]!.rules.find((r) => r.id === "n1")?.archived).toBe(true);
    expect(gradeScore(undone, allMet(MODEL), "winner")).toEqual(gradeScore(MODEL, allMet(MODEL), "winner"));
  });

  it("refuses an unknown id", () => {
    expect(() => applyOp(MODEL, { op: "rule.archive", id: "nope" })).toThrow(/No rule/);
    expect(() => applyOp(MODEL, { op: "rule.move", id: "a1", groupId: "nope", beforeId: null })).toThrow(/No group/);
  });

  it("removing an optional detail with undefined", () => {
    const withDetail = applyOp(MODEL, { op: "rule.update", id: "a1", fields: { detail: "x" } });
    const cleared = applyOp(withDetail, { op: "rule.update", id: "a1", fields: { detail: undefined } });
    expect("detail" in cleared.groups[0]!.rules[0]!).toBe(false);
  });
});

describe("modelProblems", () => {
  it("a template is valid against the template tag library", () => {
    for (const t of MODEL_TEMPLATES) expect(modelProblems(t, TAG_LIBRARY_TEMPLATE), t.name).toEqual([]);
  });

  it("names the problems", () => {
    const bad: TradingModel = {
      ...MODEL,
      name: " ",
      passMark: 1.5,
      groups: [
        { ...MODEL.groups[0]!, rules: [rule("x", { text: "two\nlines" }), rule("y", { kind: "info", mistakeTagId: tagId("mistakes", "market chased") })] },
        { ...MODEL.groups[1]!, title: "a" },
      ],
    };
    expect(modelProblems(bad, TAG_LIBRARY_TEMPLATE)).toEqual([
      "The model needs a name.",
      "The pass mark must be above 0 and at most 100%.",
      "A, rule 1: a rule is one line.",
      "A, rule 2: an Info rule is never graded, so it can't add a Mistakes tag.",
      "Group 2: another group has this title.",
      "a, rule 2: its tag is not in your Mistakes category.",
    ]);
  });

  it("one line means no line break of any kind (0015 refuses the same)", () => {
    for (const br of ["\r", "\n", "\v", "\f", "\u0085", "\u2028", "\u2029"]) {
      expect(LINE_BREAK.test(`a${br}b`), JSON.stringify(br)).toBe(true);
      expect(oneLine(`a${br}${br}b`)).toBe("a b");
    }
    expect(LINE_BREAK.test("a\tb")).toBe(false);
  });

  it("a Mistakes tag must apply by its category's scope too, as 0015 checks; archived rules are not checked", () => {
    const slq = modelTemplate("slq");
    const narrowed = TAG_LIBRARY_TEMPLATE.map((c) => (c.kind === "mistakes" ? { ...c, models: ["other"] } : c));
    expect(modelProblems(slq, narrowed).some((p) => p.includes("doesn't apply to this model"))).toBe(true);
    const archived = { ...slq, groups: slq.groups.map((g) => ({ ...g, archived: true })) };
    expect(modelProblems(archived, narrowed).some((p) => p.includes("doesn't apply to this model"))).toBe(false);
  });

  it("a Mistakes tag must apply to the model (dual sweep is not on Traditional SMC)", () => {
    const smc = modelTemplate("smc");
    const withDual = applyOp(smc, { op: "rule.update", id: "smc.s2.dxy-confirmed", fields: { mistakeTagId: tagId("mistakes", "dual sweep violation") } });
    expect(modelProblems(withDual, TAG_LIBRARY_TEMPLATE)).toEqual([`Liquidity & DXY, rule 2: the Mistakes tag "dual sweep violation" doesn't apply to this model.`]);
  });
});

describe("tag library", () => {
  const LIB = TAG_LIBRARY_TEMPLATE;
  const id = (cat: string, value: string) => tagId(cat, value);

  it("an SLQ trade needs one setup and one SLQ trend tag; pd swept is optional", () => {
    expect(checkTags(LIB, "slq", [id("setups", "slq london sweep asia"), id("slq-trend", "pro trend")])).toEqual([]);
    expect(checkTags(LIB, "slq", [id("setups", "slq london sweep asia")])).toEqual(["SLQ trend: one is needed."]);
    expect(checkTags(LIB, "slq", [id("setups", "slq london sweep asia"), id("slq-trend", "pro trend"), id("slq-trend", "counter trend")])).toEqual([
      "SLQ trend: pick one, not 2.",
    ]);
  });

  it("scopes: SMC-only categories, dual sweep on SLQ and SMC 2.0 only, nothing model-bound without a model", () => {
    expect(checkTags(LIB, "slq", [id("setups", "slq london sweep asia"), id("slq-trend", "pro trend"), id("trend", "trending")])).toEqual([
      "trending doesn't apply to this trade's model.",
    ]);
    expect(checkTags(LIB, "smc", [id("setups", "london sweep asia"), id("mistakes", "dual sweep violation")])).toEqual([
      "dual sweep violation doesn't apply to this trade's model.",
    ]);
    expect(tagsForTrade(LIB, null).map((c) => c.id)).toEqual(["discretion", "news", "mistakes"]);
    expect(checkTags(LIB, null, [id("mistakes", "wrong trigger")])).toEqual([]);
  });

  it("drops Model, Session and Execution Window (derived from the trade)", () => {
    const ids = LIB.map((c) => c.id);
    expect(ids).not.toContain("model");
    expect(ids).not.toContain("session");
    expect(ids).not.toContain("executionWindow");
  });

  it("discretion can sit beside a model's setup tag, and on a trade with no model (audit_rubric §4 v3.6)", () => {
    const d = id("discretion", "discretion");
    expect(checkTags(LIB, "slq", [id("setups", "slq london sweep asia"), id("slq-trend", "pro trend"), d])).toEqual([]);
    expect(checkTags(LIB, null, [d, id("mistakes", "wrong trigger")])).toEqual([]);
    expect(checkTags(LIB, null, [d, id("mistakes", "dual sweep violation")])).toEqual(["dual sweep violation doesn't apply to this trade's model."]);
  });
});

describe("snapshot", () => {
  it("keeps each rule's text and result, so a later edit can't change a past grade", () => {
    const slq = modelTemplate("slq");
    const results = Object.fromEntries(slq.groups.flatMap((g) => g.rules).map((r) => [r.id, "met" as const]));
    const snap = snapshotOf({
      model: slq,
      results: { ...results, "slq.s2.dxy-confirmed": "missed" },
      reasons: { "slq.s2.dxy-confirmed": "M15 close came after entry" },
      outcome: "loser",
      discretionary: false,
      gradedAt: "2026-11-16T12:59:00Z",
      riskCapPct: 1,
      riskPct: 0.98,
      r: -1.05,
      tagValue: (t) => LIB_VALUE.get(t) ?? t,
    });
    const edited = applyOp(slq, { op: "rule.update", id: "slq.s2.dxy-confirmed", fields: { text: "Changed later" } });
    expect(edited).not.toEqual(slq);
    const dxy = snap.groups[1]!.rules.find((r) => r.id === "slq.s2.dxy-confirmed")!;
    expect(dxy).toMatchObject({ text: "DXY swept and closed back inside on M15, before entry.", result: "missed", mistakeTag: { value: "no dxy confirmation" } });
    expect(snap.groups[1]!.rules.find((r) => r.kind === "info")!.result).toBe("na");
    expect(snap).toMatchObject({ verdict: "rule-break", score: { basis: "sections", passed: 4, total: 5 }, riskCapPct: 1, riskPct: 0.98, r: -1.05 });
  });

  it("keeps the risk % and R it was graded on, and a risk above the cap is a rule break (Q120, Q121)", () => {
    const slq = modelTemplate("slq");
    const results = Object.fromEntries(slq.groups.flatMap((g) => g.rules).map((r) => [r.id, "met" as const]));
    const base = { model: slq, results, outcome: "winner" as const, gradedAt: "2026-11-19T10:00:00Z", riskCapPct: 1, r: 1.95, tagValue: (t: string) => t };
    expect(snapshotOf({ ...base, discretionary: false, riskPct: 1 }).verdict).toBe("ok");
    expect(snapshotOf({ ...base, discretionary: false, riskPct: 1.2 })).toMatchObject({ verdict: "rule-break", riskPct: 1.2, riskCapPct: 1, r: 1.95 });
    // Discretionary keeps its own verdict (Q101); the flag comes from riskPct against riskCapPct.
    expect(snapshotOf({ ...base, discretionary: true, riskPct: 1.2 }).verdict).toBe("discretionary");
    // Unknown risk can't be over the cap.
    expect(snapshotOf({ ...base, discretionary: false, riskPct: null }).verdict).toBe("ok");
  });
});

describe("risk cap (Q120)", () => {
  it("is over only when risk is known and above the cap; exactly on it is within", () => {
    expect(isOverRiskCap(1, 1)).toBe(false);
    expect(isOverRiskCap(1.0001, 1)).toBe(true);
    expect(isOverRiskCap(null, 1)).toBe(false);
    expect(isOverRiskCap(2, null)).toBe(false);
    expect(riskPctOf(1000, 100_000)).toBe(1);
    expect(riskPctOf(1000, null)).toBeNull();
    expect(riskPctOf(null, 100_000)).toBeNull();
    expect(riskPctOf(1000, 0)).toBeNull();
    expect(riskPctOf(Number.NaN, 100_000)).toBeNull();
    expect(isOverRiskCap(Number.NaN, 1)).toBe(false);
    expect(isOverRiskCap(Number.POSITIVE_INFINITY, 1)).toBe(false);
  });

  it("makes the verdict a rule break and withholds A+, except discretionary keeps its verdict", () => {
    const slq = modelTemplate("slq");
    const results = Object.fromEntries(slq.groups.flatMap((g) => g.rules).map((r) => [r.id, "met" as const]));
    const input = { model: slq, results, outcome: "winner" as const, discretionary: false };
    expect(verdictOf(input)).toBe("ok");
    expect(verdictOf({ ...input, overRiskCap: true })).toBe("rule-break");
    expect(verdictOf({ ...input, discretionary: true, overRiskCap: true })).toBe("discretionary");
    expect(isAPlusGrade({ ...input, unresolvedDataFlag: false })).toBe(true);
    expect(isAPlusGrade({ ...input, unresolvedDataFlag: false, overRiskCap: true })).toBe(false);
  });
});

const LIB_VALUE = new Map(TAG_LIBRARY_TEMPLATE.flatMap((c) => c.tags.map((t) => [t.id, t.value] as const)));

describe("isAPlusScore: Q141, the risk must be checked", () => {
  const full = { complete: true, passed: 5, total: 5, hardMisses: 0, discretionary: false, overRiskCap: false, unresolvedDataFlag: false };
  it("checked and within the cap: A+; not checked: no A+; not stated (fixture screens): A+", () => {
    expect(isAPlusScore({ ...full, riskChecked: true })).toBe(true);
    expect(isAPlusScore({ ...full, riskChecked: false })).toBe(false);
    expect(isAPlusScore(full)).toBe(true);
  });
});
