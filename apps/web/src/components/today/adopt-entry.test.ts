import { describe, expect, it } from "vitest";
import { adoptEntry, encodeDraft, restoreCloseDraft, restorePlanDraft, type DayFields } from "./adopt-entry";

const saved: DayFields = { plan: "London only", mood: 6, sleep: 7, confidence: 5, note: "", tomorrow: "" };

describe("adoptEntry (N3)", () => {
  it("takes every newer value when nothing was changed here", () => {
    const incoming = { ...saved, plan: "London and NY", mood: 8, tomorrow: "Wait for the sweep" };
    expect(adoptEntry(saved, saved, incoming)).toEqual(incoming);
  });

  it("keeps a field typed here and takes the others", () => {
    const local = { ...saved, note: "Typed on this device" };
    const incoming = { ...saved, plan: "From the phone", note: "From the phone" };
    expect(adoptEntry(local, saved, incoming)).toEqual({ ...saved, plan: "From the phone", note: "Typed on this device" });
  });

  it("keeps a cleared score as cleared, not the newer one", () => {
    const local = { ...saved, mood: null };
    expect(adoptEntry(local, saved, { ...saved, mood: 9 }).mood).toBeNull();
  });
});

describe("restoring a browser draft after a remote save (N3)", () => {
  const s0 = { mood: 6, sleep: 7, confidence: 5, note: "", tomorrow: "" };

  it("switching tabs during a remote adoption keeps only the fields changed here", () => {
    // On Close: you type a note, then switch to Prepare; the draft is stored against s0.
    const typed = { ...s0, note: "Late entry, skipped" };
    const stored = encodeDraft(typed, s0);
    // While on Prepare, another device saves mood 8 and a line for tomorrow; Today adopts it.
    const s1 = { ...s0, mood: 8, tomorrow: "Wait for the sweep" };
    // Back on Close: the draft restores your note and keeps the newer mood and line.
    expect(restoreCloseDraft(stored, s1)).toEqual({ ...s1, note: "Late entry, skipped" });
  });

  it("a field changed both here and remotely keeps your value", () => {
    const stored = encodeDraft({ ...s0, mood: 3 }, s0);
    expect(restoreCloseDraft(stored, { ...s0, mood: 9 })?.mood).toBe(3);
  });

  it("an old draft without a base restores as before (it cannot tell which fields were typed)", () => {
    const v1 = JSON.stringify({ ...s0, note: "Typed" });
    const s1 = { ...s0, mood: 8 };
    // v1 stored every field; mood 6 differs from the newer 8, so v1 can't tell: it keeps the draft's value,
    // as v1 always did. A v2 draft (above) is what fixes this; v1 drafts expire with the day.
    expect(restoreCloseDraft(v1, s1)).toEqual({ ...s1, mood: 6, note: "Typed" });
  });

  it("ignores an unreadable draft", () => {
    expect(restoreCloseDraft("{", s0)).toBeNull();
    expect(restoreCloseDraft(JSON.stringify({ mood: "x" }), s0)).toBeNull();
  });

  it("a Prepare draft that wasn't changed here never brings back a stale plan", () => {
    expect(restorePlanDraft(encodeDraft("London only", "London only"), "From the phone")).toBeNull();
    expect(restorePlanDraft(encodeDraft("Mine", "London only"), "From the phone")).toBe("Mine");
    expect(restorePlanDraft("v1 text", "From the phone")).toBe("v1 text");
  });
});
