import { describe, expect, it } from "vitest";
import { adoptEntry, type DayFields } from "./adopt-entry";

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
