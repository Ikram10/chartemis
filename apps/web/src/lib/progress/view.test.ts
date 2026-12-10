import { describe, expect, it } from "vitest";
import { heatMapFrom } from "./view";

describe("heatMapFrom (audit P2-9)", () => {
  it("starts on the Monday of your first journal week", () => {
    // Wed 2 Dec 2026 → Mon 30 Nov.
    expect(heatMapFrom("2026-09-14", "2026-12-02", "2026-12-10")).toBe("2026-11-30");
  });
  it("starts this week before any journal entry", () => {
    expect(heatMapFrom("2026-09-14", null, "2026-12-10")).toBe("2026-12-07");
  });
  it("never starts before the period read", () => {
    expect(heatMapFrom("2026-09-14", "2026-03-02", "2026-12-10")).toBe("2026-09-14");
  });
  it("a Sunday start goes back to its Monday", () => {
    expect(heatMapFrom("2026-09-14", "2026-12-06", "2026-12-10")).toBe("2026-11-30");
  });
});
