import { activeRules, modelProblems, TAG_LIBRARY_TEMPLATE } from "@chartemis/core";
import type { StoreApi } from "zustand";
import { beforeEach, describe, expect, it } from "vitest";
import { rulesLinkedTo, type ModelsState } from "@/components/models-next/store";
import { isLiveModelTab, isNextModelTab, LIVE_MODEL_TABS } from "@/components/models-next/tabs";
import { disciplineOf, gradedTrades, MISSED_BY_DAY, ruleStats, sectionRate } from "./next-models-data";
import { newLabModelsStore } from "./next-models-lab";

let store: StoreApi<ModelsState> = newLabModelsStore();
const state = () => store.getState();
const initial = newLabModelsStore().getState();
const slq = () => state().entries.find((m) => m.model.id === "slq")!.model;
const rule = (id: string) => activeRules(slq()).find(({ rule }) => rule.id === id)?.rule;

describe("3R-i-b lab store", () => {
  beforeEach(() => {
    store = newLabModelsStore();
  });

  it("an edit goes through core ops and Undo restores it", () => {
    const { edit, undoLast } = state();
    edit("slq", { op: "rule.update", id: "slq.s4.limit-order", fields: { text: "Resting limit order." } });
    expect(rule("slq.s4.limit-order")!.text).toBe("Resting limit order.");
    undoLast("slq");
    expect(rule("slq.s4.limit-order")!.text).toBe("Limit order.");
    expect(state().undo.slq).toEqual([]);
  });

  it("a second model from the same template gets its own id, and the template's tag scopes follow it", async () => {
    const result = await state().addModel({ kind: "template", key: "slq" });
    expect(result).toEqual({ ok: true, slug: "slq-2" });
    const { entries, library } = state();
    const copy = entries.find((m) => m.slug === "slq-2")!;
    expect(copy.model.id).toBe("slq-2");
    expect(copy.model.name).toBe("SLQ (2)");
    expect(modelProblems(copy.model, library)).toEqual([]);
    const dual = library.flatMap((c) => c.tags).find((t) => t.value === "dual sweep violation")!;
    expect(dual.models).toContain("slq-2");
  });

  it("a blank model starts with one ungraded group and no pass mark", async () => {
    const result = await state().addModel({ kind: "blank" });
    const m = state().entries.find((x) => result.ok && x.slug === result.slug)!.model;
    expect(m.groups).toHaveLength(1);
    expect(m.groups[0]).toMatchObject({ graded: false, rules: [] });
    expect(m.passMark).toBeNull();
  });

  it("archiving and restoring a model", () => {
    const { setArchived } = state();
    setArchived("smc", true);
    expect(state().entries.find((m) => m.model.id === "smc")!.model.archived).toBe(true);
    setArchived("smc", false);
    expect(state().entries.find((m) => m.model.id === "smc")!.model.archived).toBe(false);
  });

  it("names every rule that adds a Mistakes tag, for the archive warning", () => {
    const links = rulesLinkedTo(state().entries, "mistakes.no-dxy-confirmation");
    expect(links.map((l) => l.model)).toEqual(["SLQ", "Traditional SMC", "SMC 2.0"]);
    expect(rulesLinkedTo(state().entries, "mistakes.dual-sweep-violation").map((l) => l.model)).toEqual(["SLQ", "SMC 2.0"]);
  });

  it("starts from the templates and the template tag library", () => {
    expect(initial.entries.map((m) => [m.model.id, m.slug])).toEqual([
      ["slq", "slq"],
      ["smc", "traditional-smc"],
      ["smc-2-0", "smc-2-0"],
    ]);
    expect(initial.library).toBe(TAG_LIBRARY_TEMPLATE);
  });
});

describe("rule figures on the fixture month (sample)", () => {
  const stats = ruleStats("slq");

  it("Limit order: missed once (3 Nov) over the 5 graded SLQ trades (19 Nov is unreviewed)", () => {
    const s = stats.get("slq.s4.limit-order")!;
    expect(s).toMatchObject({ applied: 5, kept: 4, missed: 1 });
    expect(s.costR!).toBeCloseTo(-0.7601, 3);
    expect(stats.get("slq.s2.dxy-confirmed")!.costR!).toBeCloseTo(-0.7445, 3);
  });

  it("the V2 rule only counts on V2 trades; NY's fixed 2R only on NY trades", () => {
    expect(stats.get("slq.s2.v2-m5-manipulation")!.applied).toBe(1);
    // Missing these did better on this month: shown as "Outperformed when missed", never as a positive cost.
    expect(stats.get("slq.s5.no-early-exit")!.costR!).toBeGreaterThan(0);
    expect(stats.get("slq.s5.no-be-before-target")!.costR!).toBeGreaterThan(0);
    expect(stats.get("slq.s5.ny-fixed-2r")!.applied + stats.get("slq.s5.london-profit-plan")!.applied).toBe(5);
  });

  it("Discipline over SLQ's graded trades is the mean of its section pass rates", () => {
    expect(disciplineOf("slq")).toMatchObject({ graded: 5 });
    expect(disciplineOf("slq").score).toBeCloseTo(80, 5);
    expect(sectionRate("slq", "slq.s5")).toEqual({ passed: 3, decided: 5 });
  });

  it("a past grade never changes when the model is edited (3R History, Q-D)", () => {
    const before = gradedTrades("slq").map((g) => [g.trade.day, g.snapshot.verdict, g.snapshot.score.passed] as const);
    const { edit } = state();
    edit("slq", { op: "rule.create", id: "x-new", groupId: "slq.s1", beforeId: null, rule: { text: "A new check", kind: "check", appliesTo: "always", mistakeTagId: null } });
    edit("slq", { op: "rule.update", id: "slq.s5.no-early-exit", fields: { kind: "hard" } });
    edit("slq", { op: "model.update", fields: { passMark: 0.6 } });
    edit("slq", { op: "rule.archive", id: "slq.s2.dxy-confirmed" });
    expect(gradedTrades("slq").map((g) => [g.trade.day, g.snapshot.verdict, g.snapshot.score.passed] as const)).toEqual(before);
    // An archived rule keeps its figures; a new rule has none.
    expect(ruleStats("slq").get("slq.s2.dxy-confirmed")).toMatchObject({ missed: 1 });
    expect(ruleStats("slq").get("x-new")).toBeUndefined();
    expect(disciplineOf("slq").score).toBeCloseTo(80, 5);
  });

  it("every failed-star reason names a rule of its template", () => {
    const ids = new Set(gradedTrades("slq").flatMap((g) => g.snapshot.groups.flatMap((x) => x.rules.map((r) => r.id))));
    for (const id of Object.values(MISSED_BY_DAY).flat()) expect(ids.has(id), id).toBe(true);
  });
});

describe("Undo and empty new rules in the lab store", () => {
  beforeEach(() => {
    store = newLabModelsStore();
  });

  it("a new rule left empty is removed along with its Undo entry", () => {
    const { edit, discardNewRule } = state();
    edit("slq", { op: "rule.create", id: "blank", groupId: "slq.s1", beforeId: null, rule: { text: "", kind: "check", appliesTo: "always", mistakeTagId: null } }, "Added a rule");
    discardNewRule("slq", "blank");
    const after = state();
    expect(after.entries[0]!.model.groups[0]!.rules.some((r) => r.id === "blank")).toBe(false);
    expect(after.undo.slq).toEqual([]);
  });

  it("Undo says what it undid", () => {
    const { edit, undoLast } = state();
    edit("slq", { op: "rule.archive", id: "slq.s4.limit-order" }, 'Archived "Limit order."');
    undoLast("slq");
    expect(state().announcement).toBe('Undone: Archived "Limit order."');
  });
});

describe("live model tabs (P0-4)", () => {
  it("keeps missed trades and hides unbuilt notes in live production", () => {
    expect(LIVE_MODEL_TABS).toEqual(["overview", "rules", "trades", "missed"]);
    expect(isLiveModelTab("missed")).toBe(true);
    expect(isLiveModelTab("notes")).toBe(false);
    expect(isNextModelTab("notes")).toBe(true);
  });
});
