import { describe, expect, it } from "vitest";
import { TAG_LIBRARY_TEMPLATE } from "../templates/tags";
import { applyTagOp, applyTagOps, invertTagOp, tagLibraryProblems, TagOpError, type TagOp } from "./tag-ops";
import type { TagLibrary } from "./tags";

const LIB: TagLibrary = TAG_LIBRARY_TEMPLATE;
const roundTrip = (lib: TagLibrary, op: TagOp) => applyTagOp(applyTagOp(lib, op), invertTagOp(lib, op));
/** Undo of a create archives the new row, so compare with archived rows left out. */
const live = (lib: TagLibrary) => lib.filter((c) => !c.archived).map((c) => ({ ...c, tags: c.tags.filter((t) => !t.archived) }));

describe("tag ops", () => {
  const ops: TagOp[] = [
    { op: "category.create", id: "c1", beforeId: "news", category: { label: "Mood", pickOne: true, required: false, models: [], noModel: true } },
    { op: "category.update", id: "news", fields: { label: "Releases", pickOne: true, description: undefined } },
    { op: "category.move", id: "mistakes", beforeId: "setups" },
    { op: "category.archive", id: "trend" },
    { op: "tag.create", id: "t1", categoryId: "mistakes", beforeId: null, tag: { value: "late entry", models: [], noModel: true } },
    { op: "tag.update", id: "mistakes.wrong-trigger", fields: { value: "wrong trigger!", models: ["slq"] } },
    { op: "tag.move", id: "mistakes.wrong-trigger", beforeId: null },
    { op: "tag.archive", id: "mistakes.wrong-trigger" },
  ];

  it("every op undoes exactly", () => {
    for (const op of ops) expect(live(roundTrip(LIB, op)), op.op).toEqual(live(LIB));
  });

  it("creates are idempotent and insert where asked", () => {
    const once = applyTagOp(LIB, ops[0]!);
    expect(applyTagOp(once, ops[0]!)).toBe(once);
    expect(once.findIndex((c) => c.id === "c1")).toBe(LIB.findIndex((c) => c.id === "news"));
    expect(once.find((c) => c.id === "c1")?.kind).toBe("custom");
  });

  it("a moved tag stays in its category", () => {
    const moved = applyTagOp(LIB, ops[6]!);
    const mistakes = moved.find((c) => c.id === "mistakes")!;
    expect(mistakes.tags.at(-1)?.id).toBe("mistakes.wrong-trigger");
    expect(mistakes.tags).toHaveLength(LIB.find((c) => c.id === "mistakes")!.tags.length);
  });

  it("refuses unknown ids", () => {
    expect(() => applyTagOp(LIB, { op: "tag.archive", id: "nope" })).toThrow(TagOpError);
    expect(() => applyTagOp(LIB, { op: "tag.create", id: "x", categoryId: "nope", beforeId: null, tag: { value: "x", models: [], noModel: true } })).toThrow(TagOpError);
  });

  it("applies a batch in order", () => {
    const after = applyTagOps(LIB, ops);
    expect(after.find((c) => c.id === "news")?.label).toBe("Releases");
    expect(after.find((c) => c.id === "trend")?.archived).toBe(true);
  });
});

describe("tagLibraryProblems", () => {
  it("the template library is valid", () => {
    expect(tagLibraryProblems(LIB)).toEqual([]);
  });

  it("finds blank names, duplicates and the archived Mistakes category", () => {
    const bad = applyTagOps(LIB, [
      { op: "category.update", id: "news", fields: { label: " " } },
      { op: "category.update", id: "trend", fields: { label: "setups" } },
      { op: "tag.create", id: "t1", categoryId: "mistakes", beforeId: null, tag: { value: "Wrong Trigger", models: [], noModel: true } },
      { op: "tag.create", id: "t2", categoryId: "mistakes", beforeId: null, tag: { value: "two\nlines", models: [], noModel: true } },
      { op: "category.archive", id: "mistakes" },
    ]);
    const problems = tagLibraryProblems(bad);
    expect(problems.some((p) => p.includes("needs a name"))).toBe(true);
    expect(problems.some((p) => p.includes("another category has this name"))).toBe(true);
    expect(problems.some((p) => p.includes("is there twice"))).toBe(true);
    expect(problems.some((p) => p.includes("one line"))).toBe(true);
    expect(problems).toContain("The Mistakes category can't be archived.");
  });

  it("an archived tag doesn't block reusing its name", () => {
    const lib = applyTagOps(LIB, [
      { op: "tag.archive", id: "mistakes.wrong-trigger" },
      { op: "tag.create", id: "t1", categoryId: "mistakes", beforeId: null, tag: { value: "wrong trigger", models: [], noModel: true } },
    ]);
    expect(tagLibraryProblems(lib)).toEqual([]);
  });
});
