import { MODEL_TEMPLATES, TAG_LIBRARY_TEMPLATE } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { createModelsStore, TAGS_SCOPE, type ModelsBackend, type SaveResult, type WireModelOp, type WireTagOp } from "./store";

/** A backend whose saves wait until the test answers them. */
function fakeBackend() {
  const sent: { scope: string; ops: readonly (WireModelOp | WireTagOp)[]; answer: (r: SaveResult) => void }[] = [];
  const pending = (scope: string, ops: readonly (WireModelOp | WireTagOp)[]) => new Promise<SaveResult>((answer) => sent.push({ scope, ops, answer }));
  const backend: ModelsBackend = {
    basePath: "/models",
    tagsPath: "/settings/tags",
    local: false,
    saveModelOps: (id, ops) => pending(id, ops),
    saveTagOps: (ops) => pending(TAGS_SCOPE, ops),
    create: async () => ({ ok: true, slug: "x" }),
    setArchived: async () => ({ ok: true, revs: {} }),
    reorder: async () => ({ ok: true, revs: {} }),
    remove: async () => ({ ok: true, revs: {} }),
    setAutoCheck: async () => ({ ok: true, revs: {} }),
  };
  return { backend, sent };
}

const slq = MODEL_TEMPLATES[0]!;
const init = { templates: [], setups: [], entries: [{ model: slq, slug: "slq", templateKey: "slq" }], library: TAG_LIBRARY_TEMPLATE, revs: { slq: 3, "slq.s4.limit-order": 5 } };
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("the Models save queue", () => {
  it("sends one batch at a time; each op names the rev it saw, counting up within the row", async () => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore(init, backend);
    const { edit } = store.getState();
    edit("slq", { op: "rule.update", id: "slq.s4.limit-order", fields: { text: "A." } });
    edit("slq", { op: "rule.update", id: "slq.s4.limit-order", fields: { text: "B." } });
    edit("slq", { op: "model.update", fields: { name: "SLQ two" } });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.ops).toEqual([{ op: "rule.update", id: "slq.s4.limit-order", fields: { text: "A." }, rev: 5 }]);
    expect(store.getState().status.slq).toBe("saving");
    sent[0]!.answer({ ok: true, revs: { "slq.s4.limit-order": 6 } });
    await tick();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.ops).toEqual([
      { op: "rule.update", id: "slq.s4.limit-order", fields: { text: "B." }, rev: 6 },
      { op: "model.update", fields: { name: "SLQ two" }, rev: 3 },
    ]);
    sent[1]!.answer({ ok: true, revs: { "slq.s4.limit-order": 7, slq: 4 } });
    await tick();
    expect(store.getState().status.slq).toBe("saved");
    expect(store.getState().revs).toMatchObject({ slq: 4, "slq.s4.limit-order": 7 });
  });

  it("a removed field travels as null, and a create needs no rev", async () => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore(init, backend);
    store.getState().edit("slq", { op: "rule.create", id: "r1", groupId: "slq.s1", beforeId: null, rule: { text: "New.", kind: "check", appliesTo: "always", mistakeTagId: null } });
    expect(sent[0]!.ops[0]).toMatchObject({ op: "rule.create", rule: { detail: null } });
    expect(sent[0]!.ops[0]).not.toHaveProperty("rev");
    sent[0]!.answer({ ok: true, revs: { r1: 1 } });
    await tick();
    store.getState().edit("slq", { op: "rule.update", id: "r1", fields: { detail: undefined } });
    expect(sent[1]!.ops[0]).toEqual({ op: "rule.update", id: "r1", fields: { detail: null }, rev: 1 });
  });

  it("a stale rev is a conflict: nothing more is sent until the page is reloaded", async () => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore(init, backend);
    store.getState().edit("slq", { op: "model.update", fields: { name: "X" } });
    sent[0]!.answer({ ok: false, conflict: true, message: "Changed in another tab." });
    await tick();
    expect(store.getState().status.slq).toBe("conflict");
    store.getState().edit("slq", { op: "model.update", fields: { name: "Y" } });
    await tick();
    expect(sent).toHaveLength(1);
  });

  it("a failed save keeps its batch, says why, and Retry sends it again", async () => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore(init, backend);
    store.getState().edit("slq", { op: "model.update", fields: { name: "X" } });
    sent[0]!.answer({ ok: false, conflict: false, message: "Another model has this name." });
    await tick();
    expect(store.getState().status.slq).toBe("failed");
    expect(store.getState().problem.slq).toBe("Another model has this name.");
    store.getState().edit("slq", { op: "model.update", fields: { name: "Z" } });
    expect(sent).toHaveLength(1);
    store.getState().retry("slq");
    expect(sent[1]!.ops.map((o) => (o as { fields: { name: string } }).fields.name)).toEqual(["X", "Z"]);
  });

  it("a new rule waits until it has text, then goes as one create; an empty one is dropped unsent", async () => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore(init, backend);
    const create = (id: string) =>
      store.getState().edit("slq", { op: "rule.create", id, groupId: "slq.s1", beforeId: null, rule: { text: "", kind: "check", appliesTo: "always", mistakeTagId: null } });
    create("kept");
    create("dropped");
    expect(sent).toHaveLength(0);
    store.getState().edit("slq", { op: "rule.update", id: "kept", fields: { kind: "hard" } });
    expect(sent).toHaveLength(0);
    store.getState().edit("slq", { op: "rule.update", id: "kept", fields: { text: "Stop below the sweep." } });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.ops).toEqual([
      { op: "rule.create", id: "kept", groupId: "slq.s1", beforeId: null, rule: { text: "Stop below the sweep.", kind: "hard", appliesTo: "always", mistakeTagId: null, detail: null } },
    ]);
    store.getState().discardNewRule("slq", "dropped");
    sent[0]!.answer({ ok: true, revs: { kept: 1 } });
    await tick();
    expect(sent).toHaveLength(1);
    expect(store.getState().entries[0]!.model.groups[0]!.rules.some((r) => r.id === "dropped")).toBe(false);
  });

  it("an edit the database would refuse is not made: a taken name, an archived model, after a conflict", async () => {
    const { backend, sent } = fakeBackend();
    const two = { ...init, entries: [...init.entries, { model: MODEL_TEMPLATES[1]!, slug: "smc", templateKey: "smc" }] };
    const store = createModelsStore(two, backend);
    const other = MODEL_TEMPLATES[1]!;
    store.getState().edit("slq", { op: "model.update", fields: { name: ` ${other.name.toUpperCase()} ` } });
    expect(sent).toHaveLength(0);
    expect(store.getState().entries[0]!.model.name).toBe("SLQ");
    expect(store.getState().notice.slq).toContain("Pick another name");
    store.getState().edit("slq", { op: "model.update", fields: { name: "SLQ London" } });
    expect(sent).toHaveLength(1);
    expect(store.getState().notice.slq).toBe("");
    sent[0]!.answer({ ok: false, conflict: true, message: "Changed in another tab." });
    await tick();
    store.getState().edit("slq", { op: "model.update", fields: { description: "x" } });
    expect(sent).toHaveLength(1);
    expect(store.getState().notice.slq).toContain("changed elsewhere");
    const archived = createModelsStore({ ...two, entries: two.entries.map((e, i) => (i === 1 ? { ...e, model: { ...e.model, archived: true } } : e)) }, backend);
    archived.getState().edit(other.id, { op: "model.update", fields: { description: "x" } });
    expect(sent).toHaveLength(1);
    expect(archived.getState().notice[other.id]).toContain("archived");
  });

  it("deleting a model archives what applied only to it, as 0015 does, and drops it from every scope", async () => {
    const { backend } = fakeBackend();
    const store = createModelsStore(init, backend);
    const only = store.getState().library.flatMap((c) => c.tags).filter((t) => t.models.length === 1 && t.models[0] === "slq" && !t.archived);
    expect(only.length).toBeGreaterThan(0);
    await store.getState().removeModel("slq");
    const after = store.getState().library;
    for (const t of only) expect(after.flatMap((c) => c.tags).find((x) => x.id === t.id)!.archived).toBe(true);
    expect(after.some((c) => c.models.includes("slq") || c.tags.some((t) => t.models.includes("slq")))).toBe(false);
    expect(after.find((c) => c.kind === "mistakes")!.archived).toBe(false);
  });

  it("narrowing a Mistakes tag away from a model whose rule adds it is not made", () => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore(init, backend);
    const linked = store.getState().entries[0]!.model.groups.flatMap((g) => g.rules).find((r) => r.mistakeTagId)!;
    store.getState().editTags({ op: "tag.update", id: linked.mistakeTagId!, fields: { models: ["nowhere"] } });
    expect(sent).toHaveLength(0);
    expect(store.getState().notice.tags).toContain("doesn't apply to this model");
  });

  it("tag edits queue in their own scope with their own Undo", async () => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore({ ...init, revs: { "mistakes.wrong-trigger": 2 } }, backend);
    store.getState().editTags({ op: "tag.update", id: "mistakes.wrong-trigger", fields: { value: "wrong entry" } }, "Renamed.");
    expect(sent[0]).toMatchObject({ scope: TAGS_SCOPE, ops: [{ op: "tag.update", rev: 2 }] });
    store.getState().undoLast(TAGS_SCOPE);
    const tag = store.getState().library.flatMap((c) => c.tags).find((t) => t.id === "mistakes.wrong-trigger")!;
    expect(tag.value).toBe("wrong trigger");
    expect(store.getState().announcement).toBe("Undone: Renamed.");
  });
});

describe("a rule whose condition changed (Q177)", () => {
  it.each([0, 99, 100, 200])("keeps replacement and undo paired after %i edits", async (count) => {
    const { backend, sent } = fakeBackend();
    const store = createModelsStore(init, backend);
    const old = "slq.s4.limit-order";
    for (let i = 0; i < count; i++) store.getState().edit("slq", { op: "model.update", fields: { name: "Model " + i } });
    store.getState().replaceRule("slq", old, "New condition.");
    expect(rulesOf(store).find((r) => r.id === old)?.archived).toBe(true);
    expect(store.getState().undo.slq).toHaveLength(Math.min(count + 1, 100));
    store.getState().undoLast("slq");
    expect(rulesOf(store).find((r) => r.id === old)?.archived).toBe(false);
    expect(rulesOf(store).find((r) => r.text === "New condition.")?.archived).toBe(true);
    expect(store.getState().undo.slq).toHaveLength(Math.min(count, 99));
    for (const batch of sent) {
      batch.answer({ ok: true, revs: {} });
      await tick();
    }
    const batches = sent.map(({ ops }) => ops.map((op) => op.op));
    expect(batches.some((ops) => ops.join(",").includes("rule.create,rule.archive"))).toBe(true);
    expect(batches.some((ops) => ops.join(",").includes("rule.restore,rule.archive"))).toBe(true);
  });
  const rulesOf = (store: ReturnType<typeof createModelsStore>) => store.getState().entries[0]!.model.groups.flatMap((g) => g.rules);
  it("is replaced in place by a new rule with the same settings, the old one archived; one Undo puts it back", () => {
    const { backend } = fakeBackend();
    const store = createModelsStore(init, backend);
    const old = rulesOf(store).find((r) => r.id === "slq.s4.limit-order")!;
    const group = store.getState().entries[0]!.model.groups.find((g) => g.rules.some((r) => r.id === old.id))!;
    const position = group.rules.filter((r) => !r.archived).findIndex((r) => r.id === old.id);
    store.getState().replaceRule("slq", old.id, "Entry by limit order at the 50% level.");
    const after = rulesOf(store);
    const fresh = after.find((r) => r.text === "Entry by limit order at the 50% level.")!;
    expect(fresh.id).not.toBe(old.id);
    expect([fresh.kind, fresh.appliesTo, fresh.mistakeTagId]).toEqual([old.kind, old.appliesTo, old.mistakeTagId]);
    expect(after.find((r) => r.id === old.id)!.archived).toBe(true);
    const g2 = store.getState().entries[0]!.model.groups.find((g) => g.id === group.id)!;
    expect(g2.rules.filter((r) => !r.archived).findIndex((r) => r.id === fresh.id)).toBe(position);
    expect(store.getState().undo.slq).toHaveLength(1);
    store.getState().undoLast("slq");
    const undone = rulesOf(store);
    expect(undone.find((r) => r.id === old.id)!.archived).toBe(false);
    expect(undone.find((r) => r.id === fresh.id)!.archived).toBe(true);
    expect(store.getState().undo.slq ?? []).toHaveLength(0);
  });
});
