import { describe, expect, it } from "vitest";
import { defaultStrategyContent, defaultTaxonomyContent, strategyProblems, type StrategyContent, type TaxonomyContent } from "./content";
import { diffForDocs, versionDiff, versionTitle } from "./diff";
import { isTaxonomyUnchanged, isUnchanged, rubricVersionOf, taxonomyVersionLabel, versionLabel } from "./versions";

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

  it("a later version whose parent isn't known names no rubric", () => {
    expect(versionLabel({ number: 3, source: "" })).toBe("Version 3");
  });

  it("refuses a version based on itself or a later one", () => {
    expect(() => versionLabel({ number: 1, source: "", basedOn: { number: 1, source: SEED } })).toThrow(RangeError);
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

  it("a changed Mistakes tag or a scope-only change is a change", () => {
    expect(isUnchanged(v1, { ...v1, automaticFails: v1.automaticFails.map((f, i) => (i === 0 ? { ...f, mistakeTag: "market chased" } : f)) })).toBe(false);
    const a: StrategyContent = { ...v1, checklist: [{ title: "Entry", rules: [{ title: "A", scope: "always" }] }] };
    expect(isUnchanged(a, { ...a, checklist: [{ title: "Entry", rules: [{ title: "A", scope: "loser" }] }] })).toBe(false);
  });

  it("an edited criterion, a dropped fail or a new checklist rule is a change", () => {
    expect(isUnchanged(v1, { ...v1, criteria: { ...v1.criteria, 2: `${v1.criteria[2]} Edited.` } })).toBe(false);
    expect(isUnchanged(v1, { ...v1, automaticFails: v1.automaticFails.slice(1) })).toBe(false);
    expect(isUnchanged(v1, { ...v1, checklist: [{ title: "Entry", rules: [{ title: "Limit order placed", scope: "always" }] }] })).toBe(false);
  });
});

describe("strategyProblems on editor input", () => {
  it("a criterion must be one line (Q107)", () => {
    const v1 = defaultStrategyContent("slq");
    expect(strategyProblems({ ...v1, criteria: { ...v1.criteria, 4: "first\nsecond" } })).toEqual(["star 4 must be one line"]);
  });

  it("a fail adds only its own Mistakes tag (Q108, Q109)", () => {
    const v1 = defaultStrategyContent("slq");
    const draft: StrategyContent = { ...v1, automaticFails: v1.automaticFails.map((f) => (f.key === "wrong-trigger" ? { ...f, mistakeTag: "no dxy confirmation" } : f)) };
    expect(strategyProblems(draft, defaultTaxonomyContent())).toEqual(['automatic fail wrong-trigger adds only its own Mistakes tag, "wrong trigger"']);
  });

  it("refuses a Mistakes tag scoped to other models (Q55)", () => {
    const smc = defaultStrategyContent("smc");
    const draft: StrategyContent = { ...smc, automaticFails: smc.automaticFails.map((f) => (f.key === "wrong-trigger" ? { ...f, mistakeTag: "dual sweep violation" } : f)) };
    expect(strategyProblems(draft, defaultTaxonomyContent())).toEqual([
      'the Mistakes tag "dual sweep violation" is not used on Traditional SMC',
      'automatic fail wrong-trigger adds only its own Mistakes tag, "wrong trigger"',
    ]);
    expect(strategyProblems(defaultStrategyContent("slq"), defaultTaxonomyContent())).toEqual([]);
    // SMC 2.0 may add it.
    expect(strategyProblems(defaultStrategyContent("smc 2.0"), defaultTaxonomyContent())).toEqual([]);
  });

  it("a Mistakes category scoped to other models puts all its tags out of scope", () => {
    const tax = defaultTaxonomyContent();
    const scoped: TaxonomyContent = { categories: tax.categories.map((c) => (c.id === "mistakes" ? { ...c, models: ["slq", "smc 2.0"] } : c)) };
    expect(strategyProblems(defaultStrategyContent("smc"), scoped)).toEqual([
      'the Mistakes tag "no dxy confirmation" is not used on Traditional SMC',
      'the Mistakes tag "wrong trigger" is not used on Traditional SMC',
    ]);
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

describe("diffForDocs keeps a multi-line value inside its bullet", () => {
  it("fences the lines, so none becomes a list item or a heading", () => {
    const v1 = defaultStrategyContent("slq");
    const v2: StrategyContent = { ...v1, criteria: { ...v1.criteria, 3: "line one\n\n- injected bullet\n### heading" } };
    const md = diffForDocs(versionTitle(v1, 1, 2), versionDiff(v1, v2));
    expect(md.slice(md.indexOf("  - After:"))).toBe(["  - After:", "    ```text", "    line one", "    ", "    - injected bullet", "    ### heading", "    ```"].join("\n"));
    expect(md.split("\n").filter((l) => /^(- |#)/.test(l))).toEqual(["### SLQ: version 1 → 2", "- **Changed** Star III — Trigger & Location"]);
  });
});

describe("isTaxonomyUnchanged", () => {
  it("is true for the same content and false after a reorder alone", () => {
    const v1 = defaultTaxonomyContent();
    expect(isTaxonomyUnchanged(v1, defaultTaxonomyContent())).toBe(true);
    const reordered: TaxonomyContent = { categories: [...v1.categories].reverse() };
    expect(isTaxonomyUnchanged(v1, reordered)).toBe(false);
  });
});

describe("taxonomyVersionLabel", () => {
  it("names no rubric version", () => {
    expect(taxonomyVersionLabel({ number: 1, source: "audit_rubric.md v3.5 §4; playbook.md §8" })).toBe("Version 1");
    expect(taxonomyVersionLabel({ number: 2, source: "", basedOn: { number: 1, source: "audit_rubric.md v3.5 §4" } })).toBe("Version 2 · edited from version 1");
  });
});
