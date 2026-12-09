import { describe, expect, it } from "vitest";
import { quickExcursionCheck, type QuickEntryRow } from "./quick-entry";

const long: QuickEntryRow = { openTime: "2026-03-23T08:20", closeTime: "2026-03-23T10:05", direction: "long", entry: 1.0862, stop: 1.0848, target: 1.089, exit: 1.089 };

describe("quickExcursionCheck (audit P0-7, Q6 on every fill)", () => {
  it("no excursion is fine", () => expect(quickExcursionCheck(long)).toEqual({ ok: true }));
  it("a long's MAE at or below the entry and MFE at or above every exit passes; exactly on them too", () => {
    expect(quickExcursionCheck({ ...long, excursion: { mae: 1.0855, mfe: 1.0895 } })).toEqual({ ok: true });
    expect(quickExcursionCheck({ ...long, excursion: { mae: 1.0862, mfe: 1.089 } })).toEqual({ ok: true });
  });
  it("an MFE short of a partial's price fails", () => {
    const row = { ...long, exit: 1.087, partials: [{ pct: 50, price: 1.0895, time: "2026-03-23T09:00" }], excursion: { mae: 1.0855, mfe: 1.089 } };
    expect(quickExcursionCheck(row)).toMatchObject({ ok: false, issues: ["mfe-worse-than-exit"] });
  });
  it("a short is checked the other way", () => {
    const short: QuickEntryRow = { ...long, direction: "short", stop: 1.0875, target: 1.083, exit: 1.083 };
    expect(quickExcursionCheck({ ...short, excursion: { mae: 1.087, mfe: 1.0825 } })).toEqual({ ok: true });
    expect(quickExcursionCheck({ ...short, excursion: { mae: 1.086, mfe: 1.0825 } })).toMatchObject({ ok: false, issues: ["mae-better-than-entry"] });
  });
  it("null while a fill price is missing", () => {
    expect(quickExcursionCheck({ ...long, exit: null, excursion: { mae: 1.0855, mfe: 1.0895 } })).toBeNull();
  });
});
