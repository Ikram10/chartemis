import { describe, expect, it } from "vitest";
import { resultLook } from "./result-style";

describe("resultLook (Q19, Q101)", () => {
  it("only a missed hard rule on a rule-following trade is crimson", () => {
    expect(resultLook("missed", true, "hard", false).className).toContain("bg-crimson");
    expect(resultLook("missed", true, "hard", true).className).not.toContain("crimson");
    expect(resultLook("missed", true, "check", false).className).not.toContain("crimson");
  });

  it("Met is quiet: no laurel fill", () => {
    expect(resultLook("met", true, "check", false).className).not.toContain("bg-laurel");
  });

  it("every chosen state has an icon, so the choice isn't colour alone", () => {
    for (const o of ["met", "missed", "na"] as const) expect(resultLook(o, true, "check", false).icon).not.toBeNull();
    expect(resultLook("met", false, "check", false).icon).toBeNull();
  });
});

describe("resultLook: chosen Met and N/A", () => {
  it("lift like a selected segment (ring, lighter fill on Midnight)", () => {
    expect(resultLook("met", true, "check", false).className).toBe("segment-active");
    expect(resultLook("na", true, "check", false).className).toBe("segment-active");
  });
});
