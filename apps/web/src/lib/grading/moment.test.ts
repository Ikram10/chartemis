import { afterEach, describe, expect, it } from "vitest";
import { SAVE_MOMENT_MS, markSaved, resetSaveMoment, savedJustNow } from "./moment";

describe("savedJustNow", () => {
  afterEach(resetSaveMoment);

  it("is false before any save", () => {
    expect(savedJustNow()).toBe(false);
    expect(savedJustNow("a")).toBe(false);
  });

  it("is true for the saved trade, and for any trade, within the moment", () => {
    markSaved("a", 1_000);
    expect(savedJustNow(undefined, 1_000 + SAVE_MOMENT_MS)).toBe(true);
    expect(savedJustNow("a", 1_200)).toBe(true);
    expect(savedJustNow("b", 1_200)).toBe(false);
  });

  it("ends after the moment, and never runs backwards", () => {
    markSaved("a", 1_000);
    expect(savedJustNow("a", 1_001 + SAVE_MOMENT_MS)).toBe(false);
    expect(savedJustNow("a", 999)).toBe(false);
  });

});
