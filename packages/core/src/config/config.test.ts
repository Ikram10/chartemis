import { describe, expect, it } from "vitest";
import { RULES } from "./rules";

/** Walk the rules object and collect every { value, src } leaf. */
function sourcedLeaves(obj: unknown, path = "RULES"): { path: string; src: unknown }[] {
  if (obj && typeof obj === "object") {
    if ("value" in obj && "src" in obj) return [{ path, src: (obj as { src: unknown }).src }];
    return Object.entries(obj).flatMap(([k, v]) => sourcedLeaves(v, `${path}.${k}`));
  }
  return [];
}

describe("rules config", () => {
  it("every value left cites a doc section; trading rules are settings now (3R-ii-a)", () => {
    const leaves = sourcedLeaves(RULES);
    expect(leaves.length).toBeGreaterThan(0);
    for (const leaf of leaves) expect((leaf.src as string).length, leaf.path).toBeGreaterThan(3);
    expect(Object.keys(RULES)).toEqual(["emotions"]);
  });

  it("holds no prop-firm limits (per-account data, not rules)", () => {
    expect("ftmo" in RULES).toBe(false);
  });
});

describe("emotions (master-plan §1, Ikram 18 Nov 2026)", () => {
  it("lists twelve emotions, four positive and eight negative, none twice", () => {
    const all = [...RULES.emotions.value.positive, ...RULES.emotions.value.negative];
    expect(RULES.emotions.value.positive).toEqual(["Calm", "Focused", "Confident", "Patient"]);
    expect(all).toHaveLength(12);
    expect(new Set(all).size).toBe(12);
  });
});
