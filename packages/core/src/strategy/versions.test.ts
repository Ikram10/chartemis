import { describe, expect, it } from "vitest";
import { defaultStrategyContent, defaultTaxonomyContent, strategyProblems, type StrategyContent } from "./content";
import { isUnchanged, rubricVersionOf, versionLabel } from "./versions";

const SEED = "audit_rubric.md v3.5 §1";

describe("versionLabel (Q104)", () => {
  it("the seeded version 1 names its rubric", () => {
    expect(versionLabel({ number: 1, source: SEED })).toBe("Version 1 · rubric v3.5");
  });

  it("an edit of version 1 names version 1 and its rubric", () => {
    expect(versionLabel({ number: 2, source: "", basedOn: { number: 1, source: SEED } })).toBe("Version 2 · edited from version 1 (rubric v3.5)");
  });

  it("a later edit names only the version it came from", () => {
    expect(versionLabel({ number: 3, source: "", basedOn: { number: 2, source: "" } })).toBe("Version 3 · edited from version 2");
  });

  it("an edit whose draft copied the seed source (before 0013) still reads as an edit", () => {
    expect(versionLabel({ number: 2, source: SEED, basedOn: { number: 1, source: SEED } })).toBe("Version 2 · edited from version 1 (rubric v3.5)");
  });

  it("a version with no doc source names no rubric", () => {
    expect(versionLabel({ number: 1, source: "" })).toBe("Version 1");
    expect(rubricVersionOf("audit_rubric.md §1")).toBeUndefined();
  });
});

describe("isUnchanged", () => {
  const v1 = defaultStrategyContent("slq");

  it("a fresh draft is unchanged", () => {
    expect(isUnchanged(v1, defaultStrategyContent("slq"))).toBe(true);
  });

  it("an edited criterion, a dropped fail or a new checklist rule is a change", () => {
    expect(isUnchanged(v1, { ...v1, criteria: { ...v1.criteria, 2: `${v1.criteria[2]} Edited.` } })).toBe(false);
    expect(isUnchanged(v1, { ...v1, automaticFails: v1.automaticFails.slice(1) })).toBe(false);
    expect(isUnchanged(v1, { ...v1, checklist: [{ title: "Entry", rules: [{ title: "Limit order placed", scope: "always" }] }] })).toBe(false);
  });
});

describe("strategyProblems on editor input", () => {
  it("refuses a Mistakes tag scoped to other models (Q55)", () => {
    const smc = defaultStrategyContent("smc");
    const draft: StrategyContent = { ...smc, automaticFails: smc.automaticFails.map((f) => (f.key === "wrong-trigger" ? { ...f, mistakeTag: "dual sweep violation" } : f)) };
    expect(strategyProblems(draft, defaultTaxonomyContent())).toEqual(['the Mistakes tag "dual sweep violation" is not used on Traditional SMC']);
    expect(strategyProblems(defaultStrategyContent("slq"), defaultTaxonomyContent())).toEqual([]);
  });

  const v1 = defaultStrategyContent("slq");

  it("a blank criterion, a blank group and a duplicated rule are each reported", () => {
    const draft: StrategyContent = {
      ...v1,
      criteria: { ...v1.criteria, 3: "  " },
      checklist: [
        { title: " ", rules: [] },
        { title: "Entry", rules: [{ title: "A", scope: "always" }, { title: "a ", scope: "winner" }] },
      ],
    };
    expect(strategyProblems(draft)).toEqual(["star 3 has no criterion", "a checklist group has no title", "two rules in Entry share a title"]);
  });
});
