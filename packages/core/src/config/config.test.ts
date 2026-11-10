import { describe, expect, it } from "vitest";
import { RULES } from "./rules";
import { TAXONOMY, tagsFor } from "./taxonomy";

/** Walk the rules object and collect every { value, src } leaf. */
function sourcedLeaves(obj: unknown, path = "RULES"): { path: string; src: unknown }[] {
  if (obj && typeof obj === "object") {
    if ("value" in obj && "src" in obj) return [{ path, src: (obj as { src: unknown }).src }];
    return Object.entries(obj).flatMap(([k, v]) => sourcedLeaves(v, `${path}.${k}`));
  }
  return [];
}

describe("rules config", () => {
  it("every rule value cites a doc section", () => {
    const leaves = sourcedLeaves({ ...RULES, version: undefined });
    expect(leaves.length).toBeGreaterThan(10);
    for (const leaf of leaves) {
      expect(typeof leaf.src, leaf.path).toBe("string");
      expect((leaf.src as string).length, leaf.path).toBeGreaterThan(3);
    }
  });

  it("matches risk_management.md v4", () => {
    expect(RULES.risk.maxRiskPct.value).toBe(1);
    expect(RULES.risk.discretionRiskPct.value).toBe(0.5);
    expect(RULES.risk.dailyStopPct.value).toBe(-2);
    expect(RULES.risk.maxTradesPerDay.value).toBe(3);
    expect(RULES.risk.maxCombinedOpenRiskPct.value).toBe(1);
    expect(RULES.risk.drawdown.value).toEqual({ triggerPct: -5, reducedRiskPct: 0.5, restoreAtPct: -2.5 });
    expect(RULES.minR.value).toEqual({ slq: 2, smc: 5, "smc 2.0": 5 });
    expect(RULES.news.windowMinutes.value).toBe(15);
  });

  it("FTMO limits are not invented (pending Q3)", () => {
    expect(RULES.ftmo.value.dailyLossPct).toBeNull();
    expect(RULES.ftmo.value.maxLossPct).toBeNull();
  });
});

describe("taxonomy", () => {
  it("has every audit_rubric §4 category", () => {
    expect(TAXONOMY.map((c) => c.id)).toEqual([
      "model", "trend", "setups", "session", "premiumDiscount", "poi", "news", "executionWindow", "mistakes",
    ]);
  });

  it("has 15 setup tags, each tied to a model", () => {
    const setups = tagsFor("setups");
    expect(setups).toHaveLength(15);
    for (const t of setups) expect(t.model).toBeDefined();
  });

  it("recommended mistake tags are flagged, not silently active (pending Q9)", () => {
    const rec = tagsFor("mistakes").filter((t) => t.status === "recommended").map((t) => t.value);
    expect(rec).toEqual(["wrong trigger", "dual sweep violation", "no dxy confirmation"]);
  });

  it("tag values are unique within each category", () => {
    for (const c of TAXONOMY) {
      const values = c.tags.map((t) => t.value);
      expect(new Set(values).size, c.id).toBe(values.length);
    }
  });
});
