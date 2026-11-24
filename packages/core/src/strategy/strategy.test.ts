import { describe, expect, it } from "vitest";
import { AUTOMATIC_FAILS, automaticFailsFor, MODEL_IDS, RUBRIC_CRITERIA, RUBRIC_STARS } from "../config/rubric";
import { TAXONOMY, TAXONOMY_VERSION, type TagCategory } from "../config/taxonomy";
import { defaultStrategyContent, defaultTaxonomyContent, strategyProblems, tagsForModel, taxonomyProblems, type StrategyContent } from "./content";
import { diffForDocs, taxonomyDiff, versionDiff, versionTitle } from "./diff";
import { seedPayload } from "./seed";
import { mistakeTagsFor, reviewVerdict } from "./verdict";

describe("reviewVerdict (Q18)", () => {
  it("any automatic fail is a rule break, whatever the stars", () => {
    expect(reviewVerdict(4, ["no-dxy-confirmation"])).toBe("rule-break");
    expect(reviewVerdict(5, ["wrong-trigger"])).toBe("rule-break");
    expect(reviewVerdict(5, ["dual-sweep", "wrong-trigger"])).toBe("rule-break");
  });

  it("with no automatic fail it follows the rating scale", () => {
    expect(reviewVerdict(5, [])).toBe("a-plus-execution");
    expect(reviewVerdict(4, [])).toBe("acceptable");
    expect(reviewVerdict(3, [])).toBe("rule-break");
  });

  it("takes the fails or just whether there are any", () => {
    expect(reviewVerdict(5, true)).toBe("rule-break");
    expect(reviewVerdict(4, false)).toBe("acceptable");
  });

  it("still rejects an impossible star count", () => {
    expect(() => reviewVerdict(6, ["wrong-trigger"])).toThrow(RangeError);
  });
});

describe("mistakeTagsFor (Q18)", () => {
  it("adds each fail's Mistakes tag, in the version's order, once", () => {
    const slq = defaultStrategyContent("slq").automaticFails;
    expect(mistakeTagsFor(["wrong-trigger", "no-dxy-confirmation", "wrong-trigger"], slq)).toEqual(["no dxy confirmation", "wrong trigger"]);
    expect(mistakeTagsFor(["dual-sweep"], slq)).toEqual(["dual sweep violation"]);
    expect(mistakeTagsFor([], slq)).toEqual([]);
  });

  it("every fail's tag is an active Mistakes tag", () => {
    const mistakes = TAXONOMY.find((c) => c.id === "mistakes")!.tags.map((t) => t.value);
    for (const f of AUTOMATIC_FAILS) expect(mistakes).toContain(f.mistakeTag);
  });

  it("uses the graded version's fails and refuses one it does not have", () => {
    const smc = defaultStrategyContent("smc").automaticFails;
    expect(() => mistakeTagsFor(["dual-sweep"], smc)).toThrow(RangeError);
    expect(mistakeTagsFor(["wrong-trigger"], [{ key: "wrong-trigger", label: "x", mistakeTag: "renamed" }])).toEqual(["renamed"]);
  });
});

describe("default content and seed", () => {
  it("each model's version 1 equals the rubric criteria and its own automatic fails", () => {
    for (const model of MODEL_IDS) {
      const c = defaultStrategyContent(model);
      for (const s of RUBRIC_STARS) expect(c.criteria[s.star], `${model} ${s.star}`).toBe(RUBRIC_CRITERIA[model][s.star]);
      expect(c.automaticFails.map((f) => f.key)).toEqual(automaticFailsFor(model).map((f) => f.id));
      expect(c.checklist).toEqual([]);
      expect(strategyProblems(c)).toEqual([]);
    }
    expect(defaultStrategyContent("smc").automaticFails.map((f) => f.key)).not.toContain("dual-sweep");
  });

  it("the seed payload copies the constants cell by cell", () => {
    const seed = seedPayload();
    expect(seed.strategies.map((s) => `${s.model} ${s.name}`)).toEqual(["slq SLQ", "smc Traditional SMC", "smc 2.0 SMC 2.0"]);
    for (const s of seed.strategies) {
      expect(s.criteria.map((c) => c.star)).toEqual([1, 2, 3, 4, 5]);
      for (const c of s.criteria) expect(c.criterion).toBe(RUBRIC_CRITERIA[s.model][c.star as 1 | 2 | 3 | 4 | 5]);
      expect(s.auto_fails.map((f) => [f.key, f.label, f.mistake_tag])).toEqual(automaticFailsFor(s.model).map((f) => [f.id, f.label, f.mistakeTag]));
      expect(s.rule_groups).toEqual([]);
      expect(s.source).toBe("audit_rubric.md v3.5 §1");
    }

    expect(seed.taxonomy.source).toContain(TAXONOMY_VERSION);
    expect(seed.taxonomy.categories.map((c) => c.key)).toEqual(TAXONOMY.map((c) => c.id));
    for (const [i, c] of seed.taxonomy.categories.entries()) {
      const src = TAXONOMY[i]!;
      expect([c.label, c.description, c.src, c.models]).toEqual([src.label, src.description ?? null, src.src, src.models ?? null]);
      expect(c.tags).toEqual(
        src.tags.map((t, j) => ({
          value: t.value,
          description: t.description ?? null,
          aliases: t.aliases ?? [],
          setup_model: t.model ?? null,
          pick_group: t.pick?.group ?? null,
          pick_required: t.pick?.required ?? null,
          models: t.models ?? null,
          sort: j + 1,
        })),
      );
    }
  });

  it("the payload survives a JSON round trip unchanged (it is sent to the database as JSON)", () => {
    const seed = seedPayload();
    expect(JSON.parse(JSON.stringify(seed))).toEqual(seed);
  });
});

describe("strategyProblems", () => {
  it("refuses a blank criterion, a doubled fail and blank checklist titles", () => {
    const base = defaultStrategyContent("slq");
    const bad: StrategyContent = {
      ...base,
      criteria: { ...base.criteria, 2: "  " },
      automaticFails: [...base.automaticFails, base.automaticFails[0]!],
      checklist: [
        { title: "Bias", rules: [{ title: "", scope: "always" }] },
        { title: "bias", rules: [] },
      ],
    };
    expect(strategyProblems(bad)).toEqual([
      "star 2 has no criterion",
      "an automatic fail is listed twice",
      "two checklist groups share a title",
      "a rule in Bias has no title",
    ]);
  });

  it("refuses two rules with one title, dual sweep on Traditional SMC, and a Mistakes tag the taxonomy lacks", () => {
    const slq = defaultStrategyContent("slq");
    expect(
      strategyProblems({ ...slq, checklist: [{ title: "Bias", rules: [{ title: "Bias written", scope: "always" }, { title: "bias written ", scope: "winner" }] }] }),
    ).toEqual(["two rules in Bias share a title"]);
    const smc = defaultStrategyContent("smc");
    const dual = defaultStrategyContent("slq").automaticFails.find((f) => f.key === "dual-sweep")!;
    expect(strategyProblems({ ...smc, automaticFails: [...smc.automaticFails, dual] })).toEqual(["dual sweep is not an automatic fail on Traditional SMC"]);
    const renamed = { ...slq, automaticFails: slq.automaticFails.map((f) => (f.key === "wrong-trigger" ? { ...f, mistakeTag: "bad trigger" } : f)) };
    expect(strategyProblems(renamed, defaultTaxonomyContent())).toEqual([
      'the Mistakes tag "bad trigger" is not in the taxonomy',
      'automatic fail wrong-trigger adds only its own Mistakes tag, "wrong trigger"',
    ]);
    for (const model of MODEL_IDS) expect(strategyProblems(defaultStrategyContent(model), defaultTaxonomyContent())).toEqual([]);
  });
});

describe("taxonomyProblems", () => {
  const v1 = defaultTaxonomyContent();
  const inUse = AUTOMATIC_FAILS.map((f) => f.mistakeTag);

  it("version 1 has no problems", () => {
    expect(taxonomyProblems(v1, inUse)).toEqual([]);
  });

  it("refuses a missing Mistakes category, a mixed pick group, a setup with no model and a dropped tag in use", () => {
    expect(taxonomyProblems({ categories: v1.categories.filter((c) => c.id !== "mistakes") })).toEqual([
      "a taxonomy needs its Setups and Mistakes categories",
    ]);
    const edited = {
      categories: v1.categories.map((c) =>
        c.id === "setups"
          ? { ...c, tags: c.tags.map((t) => (t.value === "counter trend" ? { ...t, pick: { group: "slq trend", required: false } } : t.value === "discretion" ? { value: "discretion" } : t)) }
          : c.id === "mistakes"
            ? { ...c, tags: c.tags.filter((t) => t.value !== "wrong trigger") }
            : c.id === "trend"
              ? { ...c, models: ["smc", "smc"] as const }
              : c,
      ),
    };
    expect(taxonomyProblems(edited, inUse)).toEqual([
      "Trend lists a model twice",
      "Setups / discretion: only Setups tags name a model, and each one does",
      "the slq trend pick group mixes required and optional tags",
      'the Mistakes tag "wrong trigger" is used by an automatic fail',
    ]);
  });
});

describe("versionDiff (Q98)", () => {
  const v1 = defaultStrategyContent("slq");

  it("no change gives an empty diff", () => {
    expect(versionDiff(v1, defaultStrategyContent("slq"))).toEqual([]);
    expect(diffForDocs(versionTitle(v1, 1, 2), [])).toBe("### SLQ: version 1 → 2\n\nNo changes.");
  });

  it("a reworded star II is one changed line with before and after", () => {
    const v2: StrategyContent = { ...v1, criteria: { ...v1.criteria, 2: "New star II wording." } };
    expect(versionDiff(v1, v2)).toEqual([
      { kind: "changed", item: "Star II — Liquidity & DXY", before: RUBRIC_CRITERIA.slq[2], after: "New star II wording." },
    ]);
  });

  it("lists added and removed automatic fails and checklist rules", () => {
    const v2: StrategyContent = {
      ...v1,
      automaticFails: v1.automaticFails.filter((f) => f.key !== "dual-sweep"),
      checklist: [{ title: "Bias", rules: [{ title: "Daily bias written", scope: "always" }] }],
    };
    expect(versionDiff(v1, v2)).toEqual([
      { kind: "removed", item: "Automatic fail: SLQ or SMC 2.0 taken after a dual sweep", before: "SLQ or SMC 2.0 taken after a dual sweep (adds dual sweep violation)" },
      { kind: "added", item: "Checklist group: Bias", after: "Daily bias written (Every trade)" },
    ]);
    const v3: StrategyContent = { ...v2, checklist: [{ title: "Bias", rules: [{ title: "Daily bias written", scope: "winner" }, { title: "DXY marked", scope: "always" }] }] };
    expect(versionDiff(v2, v3)).toEqual([
      { kind: "changed", item: "Checklist Bias: Daily bias written — applies to", before: "Every trade", after: "Winners" },
      { kind: "added", item: "Checklist Bias: DXY marked", after: "DXY marked (Every trade)" },
    ]);
  });

  it("a reorder or a case-only rename is a change, so the draft can be published and copied", () => {
    const a = { title: "A", scope: "always" as const };
    const b = { title: "B", scope: "always" as const };
    const v2: StrategyContent = { ...v1, checklist: [{ title: "Entry", rules: [a, b] }, { title: "Exit", rules: [] }] };
    expect(versionDiff(v2, { ...v2, checklist: [{ title: "Entry", rules: [b, a] }, { title: "Exit", rules: [] }] })).toEqual([
      { kind: "changed", item: "Checklist Entry: rule order", before: "A, B", after: "B, A" },
    ]);
    expect(versionDiff(v2, { ...v2, checklist: [{ title: "Exit", rules: [] }, { title: "Entry", rules: [a, b] }] })).toEqual([
      { kind: "changed", item: "Checklist group order", before: "Entry, Exit", after: "Exit, Entry" },
    ]);
    expect(versionDiff(v2, { ...v2, checklist: [{ title: "entry", rules: [{ title: "a", scope: "always" }, b] }, { title: "Exit", rules: [] }] })).toEqual([
      { kind: "changed", item: "Checklist group Entry: title", before: "Entry", after: "entry" },
      { kind: "changed", item: "Checklist entry: A — title", before: "A", after: "a" },
    ]);
  });

  it("names an automatic fail by its label, never its key", () => {
    const v2: StrategyContent = { ...v1, automaticFails: v1.automaticFails.map((f) => (f.key === "wrong-trigger" ? { ...f, label: "Wrong trigger" } : f)) };
    expect(versionDiff(v1, v2)).toEqual([
      { kind: "changed", item: 'Automatic fail "Trigger doesn\'t match the logged model": label', before: "Trigger doesn't match the logged model", after: "Wrong trigger" },
    ]);
  });

  it("refuses to compare two models", () => {
    expect(() => versionDiff(v1, defaultStrategyContent("smc"))).toThrow(RangeError);
  });

  it("renders Markdown for the docs", () => {
    const v2: StrategyContent = { ...v1, criteria: { ...v1.criteria, 5: "Fixed 2R." } };
    expect(diffForDocs(versionTitle(v1, 1, 2), versionDiff(v1, v2))).toBe(
      ["### SLQ: version 1 → 2", "", "- **Changed** Star V — Management", `  - Before: ${RUBRIC_CRITERIA.slq[5]}`, "  - After: Fixed 2R."].join("\n"),
    );
  });
});

describe("taxonomyDiff", () => {
  const v1 = defaultTaxonomyContent();
  const edit = (id: string, f: (c: TagCategory) => TagCategory) => ({ categories: v1.categories.map((c) => (c.id === id ? f(c) : c)) });

  it("no change gives an empty diff", () => {
    expect(taxonomyDiff(v1, defaultTaxonomyContent())).toEqual([]);
  });

  it("lists a new tag, a removed tag and a changed description", () => {
    const v2 = edit("mistakes", (c) => ({
      ...c,
      tags: [
        ...c.tags.filter((t) => t.value !== "market chased").map((t) => (t.value === "wrong trigger" ? { ...t, description: "Trigger is not the model's" } : t)),
        { value: "late entry", description: "Entered after the window" },
      ],
    }));
    expect(taxonomyDiff(v1, v2)).toEqual([
      { kind: "removed", item: "Mistakes / market chased", before: "Market order instead of a resting limit" },
      { kind: "changed", item: "Mistakes / wrong trigger: description", before: "Trigger doesn't match the logged model", after: "Trigger is not the model's" },
      { kind: "added", item: "Mistakes / late entry", after: "Entered after the window" },
    ]);
  });

  it("lists a scope change on a category", () => {
    const v2 = edit("trend", (c) => ({ ...c, models: ["smc"] }));
    expect(taxonomyDiff(v1, v2)).toEqual([{ kind: "changed", item: "Trend: models", before: "smc, smc 2.0", after: "smc" }]);
  });
});

describe("tagsForModel (playbook §8, Q29)", () => {
  const v1 = defaultTaxonomyContent();
  const ids = (model: Parameters<typeof tagsForModel>[1]) => tagsForModel(v1, model).map((c) => c.id);
  const values = (model: Parameters<typeof tagsForModel>[1], id: string) => tagsForModel(v1, model).find((c) => c.id === id)?.tags.map((t) => t.value);

  it("SLQ carries no Trend, POI or Premium/Discount; SMC carries them", () => {
    expect(ids("slq")).toEqual(["model", "setups", "session", "news", "executionWindow", "mistakes"]);
    expect(ids("smc")).toEqual(["model", "trend", "setups", "session", "premiumDiscount", "poi", "news", "executionWindow", "mistakes"]);
  });

  it("keeps only the model's own Model tag and setups, and scoped mistakes", () => {
    expect(values("smc 2.0", "model")).toEqual(["smc 2.0"]);
    expect(values("smc 2.0", "setups")).toEqual(["smc 2.0 m5 liquidation"]);
    expect(values("slq", "setups")).toEqual(["slq london sweep asia", "slq frankfurt sweep asia", "slq ny sweep london", "slq lull sweep london", "pro trend", "counter trend", "pd swept"]);
    expect(values("smc", "mistakes")).not.toContain("dual sweep violation");
    expect(values("slq", "mistakes")).toContain("dual sweep violation");
  });

  it("a discretion trade gets the discretion setup, News, Execution Window, Session and Mistakes", () => {
    expect(ids("discretion")).toEqual(["setups", "session", "news", "executionWindow", "mistakes"]);
    expect(values("discretion", "setups")).toEqual(["discretion"]);
    expect(values("discretion", "mistakes")).not.toContain("dual sweep violation");
    expect(values("discretion", "mistakes")).toContain("wrong trigger");
    expect(values("smc 2.0", "mistakes")).toContain("dual sweep violation");
  });
});
