import { describe, expect, it } from "vitest";
import type { GradeDraft } from "./engine";
import { draftKey, parseDraft, reconcile, sameDraft } from "./server-drafts";

const d = (over: Partial<GradeDraft> = {}): GradeDraft => ({ modelId: "m", discretionary: false, results: {}, reasons: {}, tagIds: [], emotion: null, executionStars: null, stopText: "", ...over });
const ALL = new Set(["t1", "t2", "t3", "t4", "t5"]);

describe("parseDraft", () => {
  it("reads a draft and its optional stars", () => {
    expect(parseDraft(d({ results: { r1: "met" }, executionStars: 4 }))).toEqual(d({ results: { r1: "met" }, executionStars: 4 }));
    expect(parseDraft({ ...d(), executionStars: undefined })?.executionStars).toBeNull();
  });
  it("refuses a body that isn't a draft", () => {
    for (const bad of [null, [], "x", { ...d(), results: { r1: "maybe" } }, { ...d(), tagIds: [1] }, { ...d(), executionStars: 6 }, { ...d(), discretionary: "no" }, { ...d(), stopText: 1 }]) {
      expect(parseDraft(bad)).toBeNull();
    }
  });
});

describe("sameDraft", () => {
  it("ignores key and tag order", () => {
    expect(sameDraft(d({ results: { a: "met", b: "missed" }, tagIds: ["x", "y"] }), d({ results: { b: "missed", a: "met" }, tagIds: ["y", "x"] }))).toBe(true);
    expect(draftKey(d({ stopText: "1.1" }))).not.toBe(draftKey(d({ stopText: "1.2" })));
  });
});

describe("reconcile", () => {
  it("takes a draft started on another device", () => {
    const r = reconcile({}, {}, { t1: { body: d({ emotion: "Calm" }), rev: 3 } }, ALL);
    expect(r.drafts.t1?.emotion).toBe("Calm");
    expect(r.revs.t1).toBe(3);
    expect(r.conflicts).toEqual({});
  });
  it("keeps edits not sent yet when they were based on the server's rev", () => {
    const r = reconcile({ t1: d({ emotion: "Tired" }) }, { t1: 3 }, { t1: { body: d(), rev: 3 } }, ALL);
    expect(r.drafts.t1?.emotion).toBe("Tired");
    expect(r.revs.t1).toBe(3);
    expect(r.conflicts).toEqual({});
  });
  it("asks when the other device saved since", () => {
    const r = reconcile({ t1: d({ emotion: "Tired" }) }, { t1: 2 }, { t1: { body: d({ emotion: "Calm" }), rev: 3 } }, ALL);
    expect(r.drafts.t1?.emotion).toBe("Tired");
    expect(r.conflicts.t1).toEqual({ theirs: d({ emotion: "Calm" }), rev: 3 });
  });
  it("is in step when both are equal, whatever the rev", () => {
    const r = reconcile({ t1: d() }, {}, { t1: { body: d(), rev: 5 } }, ALL);
    expect(r.conflicts).toEqual({});
    expect(r.revs.t1).toBe(5);
  });
  it("sends a draft that never reached the server, and drops one finished elsewhere", () => {
    const r = reconcile({ t1: d(), t2: d() }, { t2: 4 }, {}, ALL);
    expect(r.revs.t1).toBe(0);
    expect(r.drafts.t2).toBeUndefined();
  });
  it("leaves trades this page can't grade alone", () => {
    const r = reconcile({ x: d() }, {}, { y: { body: d(), rev: 1 } }, ALL);
    expect(r.drafts).toEqual({});
  });
});
