import { describe, expect, it } from "vitest";
import { AUTOMATIC_FAILS, automaticFailsFor, MODEL_IDS, RUBRIC_CRITERIA, RUBRIC_STARS } from "../config/rubric";
import { TAXONOMY, TAXONOMY_VERSION, type TagCategory } from "../config/taxonomy";
import { defaultStrategyContent, defaultTaxonomyContent, strategyProblems, tagsForModel, taxonomyProblems, type StrategyContent, type TagInUse, type TaxonomyContent } from "./content";
import { diffForDocs, taxonomyDiff, taxonomyVersionTitle, versionDiff, versionTitle } from "./diff";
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
  // Every model's version-1 fails, as the publish check reads them (Q55 in reverse).
  const inUse: TagInUse[] = MODEL_IDS.flatMap((model) => automaticFailsFor(model).map((f) => ({ tag: f.mistakeTag, model })));
  const edit = (id: string, f: (c: TagCategory) => TagCategory): TaxonomyContent => ({ categories: v1.categories.map((c) => (c.id === id ? f(c) : c)) });
  // A saved version: every tag carries a lineage (Q103).
  const saved: TaxonomyContent = { categories: v1.categories.map((c) => ({ ...c, tags: c.tags.map((t) => ({ ...t, lineage: `${c.id}:${t.value}` })) })) };

  it("every version-1 fail tag is in use on its model", () => {
    expect(inUse.filter((u) => u.tag === "wrong trigger").map((u) => u.model)).toEqual(MODEL_IDS.filter((m) => automaticFailsFor(m).some((f) => f.id === "wrong-trigger")));
    expect(inUse.some((u) => u.tag === "dual sweep violation" && u.model === "smc")).toBe(false);
  });

  it("refuses narrowing a fail's Mistakes tag off a model whose fail adds it (Q55 in reverse)", () => {
    const tagNarrowed = edit("mistakes", (c) => ({ ...c, tags: c.tags.map((t) => (t.value === "wrong trigger" ? { ...t, models: ["slq", "smc 2.0"] as const } : t)) }));
    expect(taxonomyProblems(tagNarrowed, inUse)).toEqual(['the Mistakes tag "wrong trigger" is added by an automatic fail on Traditional SMC, so it must stay used there']);
    const categoryNarrowed = edit("mistakes", (c) => ({ ...c, models: ["slq", "smc 2.0", "discretion"] as const }));
    expect(taxonomyProblems(categoryNarrowed, inUse)).toEqual([
      'the Mistakes tag "no dxy confirmation" is added by an automatic fail on Traditional SMC, so it must stay used there',
      'the Mistakes tag "wrong trigger" is added by an automatic fail on Traditional SMC, so it must stay used there',
    ]);
    // With no fail on Traditional SMC adding it, the same narrowing is fine.
    expect(taxonomyProblems(tagNarrowed, inUse.filter((u) => u.model !== "smc"))).toEqual([]);
  });

  it("reports a dropped fail tag once, however many models add it", () => {
    const dropped = edit("mistakes", (c) => ({ ...c, tags: c.tags.filter((t) => t.value !== "wrong trigger") }));
    expect(taxonomyProblems(dropped, inUse)).toEqual(['the Mistakes tag "wrong trigger" is used by an automatic fail']);
  });

  it("refuses duplicate, blank, multi-line and over-long names, and a bad category key", () => {
    const edited: TaxonomyContent = {
      categories: [
        ...v1.categories.map((c) =>
          c.id === "news"
            ? { ...c, tags: [...c.tags, { value: "Red Folder" }, { value: "red folder " }, { value: " " }, { value: "two\nlines" }, { value: "x".repeat(81) }] }
            : c,
        ),
        { id: "News", label: "news", src: "", tags: [] },
        { id: "1bad", label: "", src: "", tags: [] },
      ],
    };
    expect(taxonomyProblems(edited)).toEqual([
      "two categories share a key",
      "two categories share a name",
      "two tags in News share a name",
      "a tag in News has no name",
      "News / two\nlines: the name must be one line",
      `News / ${"x".repeat(81)}: the name is longer than 80 characters`,
      "news has a key the database can't store",
      "A category has a key the database can't store",
      "a category has no name",
    ]);
  });

  it("Q110: kept categories and tags keep their models, setup and pick group; new tags choose their own", () => {
    const ed = (id: string, f: (c: TagCategory) => TagCategory): TaxonomyContent => ({ categories: saved.categories.map((c) => (c.id === id ? f(c) : c)) });
    const setTag = (id: string, value: string, patch: object) => ed(id, (c) => ({ ...c, tags: c.tags.map((t) => (t.value === value ? { ...t, ...patch } : t)) }));
    expect(taxonomyProblems(ed("trend", (c) => ({ ...c, models: undefined })), [], saved)).toEqual(["Trend: the models it is used on are set by the playbook, so they can't change"]);
    expect(taxonomyProblems(setTag("mistakes", "dual sweep violation", { models: undefined }), [], saved)).toEqual([
      "Mistakes / dual sweep violation: its models, setup and pick group are set by the playbook, so they can't change",
    ]);
    expect(taxonomyProblems(setTag("mistakes", "market chased", { models: ["slq", "smc", "smc 2.0"] }), [], saved)).toEqual([
      "Mistakes / market chased: its models, setup and pick group are set by the playbook, so they can't change",
    ]);
    expect(taxonomyProblems(setTag("setups", "pro trend", { model: "smc" }), [], saved)).toContain(
      "Setups / pro trend: its models, setup and pick group are set by the playbook, so they can't change",
    );
    // A rename and a new description are fine; so is a new tag with its own scope.
    const renamed = setTag("news", "no news", { value: "quiet day", description: "Sample" });
    const added = { categories: renamed.categories.map((c) => (c.id === "news" ? { ...c, tags: [...c.tags, { value: "sample", models: ["slq"] as const }] } : c)) };
    expect(taxonomyProblems(added, [], saved)).toEqual([]);
  });

  it("Q110: pick tags stay, no new tag joins a group, and every model keeps a setup tag", () => {
    const ed = (f: (c: TagCategory) => TagCategory): TaxonomyContent => ({ categories: saved.categories.map((c) => (c.id === "setups" ? f(c) : c)) });
    expect(taxonomyProblems(ed((c) => ({ ...c, tags: c.tags.filter((t) => t.value !== "counter trend") })), [], saved)).toEqual([
      "Setups / counter trend is in the slq trend pick group, so it can't be removed",
    ]);
    expect(taxonomyProblems(ed((c) => ({ ...c, tags: [...c.tags, { value: "flat trend", model: "slq", pick: { group: "slq trend", required: true } }] })), [], saved)).toEqual([
      "Setups / flat trend: a new tag can't join a pick group",
    ]);
    expect(taxonomyProblems(ed((c) => ({ ...c, tags: c.tags.filter((t) => t.model !== "smc 2.0") })), [], saved)).toEqual([
      "every SMC 2.0 trade needs a setup tag, so the last one can't be removed",
    ]);
    expect(taxonomyProblems(ed((c) => ({ ...c, tags: c.tags.filter((t) => t.value !== "discretion") })), [], saved)).toEqual([
      "every discretion trade needs a setup tag, so the last one can't be removed",
    ]);
    expect(taxonomyProblems(ed((c) => ({ ...c, tags: c.tags.filter((t) => t.value !== "london sweep asia") })), [], saved)).toEqual([]);
  });

  it("refuses an empty model list, a pick group outside Setups and a changed source line", () => {
    const ed = (id: string, f: (c: TagCategory) => TagCategory): TaxonomyContent => ({ categories: saved.categories.map((c) => (c.id === id ? f(c) : c)) });
    expect(taxonomyProblems(ed("news", (c) => ({ ...c, models: [] })))).toEqual(["News must be used on at least one model"]);
    expect(taxonomyProblems(ed("news", (c) => ({ ...c, tags: [...c.tags, { value: "x", pick: { group: "g", required: false } }] })))).toEqual([
      "News / x: only Setups tags have a pick group (playbook §8)",
    ]);
    expect(taxonomyProblems(ed("news", (c) => ({ ...c, src: "other" })), [], saved)).toEqual(["News: the source line can't change"]);
  });

  it("with the base, refuses editing or removing a locked category and a tag from elsewhere (Q103)", () => {
    const relabel = { categories: saved.categories.map((c) => (c.id === "session" ? { ...c, label: "Sessions" } : c)) };
    expect(taxonomyProblems(relabel, [], saved)).toEqual(["Session is derived from the open time, so it can't be edited"]);
    const removed = { categories: saved.categories.filter((c) => c.id !== "model") };
    expect(taxonomyProblems(removed, [], saved)).toEqual(["Model lists the three models, which are fixed, so it can't be removed"]);
    const moved = {
      categories: saved.categories.map((c) => (c.id === "news" ? { ...c, tags: [...c.tags, { value: "market chased", lineage: "mistakes:market chased" }] } : c)),
    };
    expect(taxonomyProblems(moved, [], saved)).toEqual(["News / market chased: this tag came from another category or version"]);
    const twin = { categories: saved.categories.map((c) => (c.id === "news" ? { ...c, tags: [...c.tags, { ...c.tags[0]!, value: "copy" }] } : c)) };
    expect(taxonomyProblems(twin, [], saved)).toEqual(["two tags in News are the same tag"]);
    expect(taxonomyProblems(saved, inUse, saved)).toEqual([]);
  });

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
  const saved: TaxonomyContent = { categories: v1.categories.map((c) => ({ ...c, tags: c.tags.map((t) => ({ ...t, lineage: `${c.id}:${t.value}` })) })) };
  const editSaved = (id: string, f: (c: TagCategory) => TagCategory) => ({ categories: saved.categories.map((c) => (c.id === id ? f(c) : c)) });

  it("a rename of a saved tag is one name line, not a remove and an add (Q103)", () => {
    const v2 = editSaved("mistakes", (c) => ({ ...c, tags: c.tags.map((t) => (t.value === "market chased" ? { ...t, value: "chased the market" } : t)) }));
    expect(taxonomyDiff(saved, v2)).toEqual([{ kind: "changed", item: "Mistakes / market chased: name", before: "market chased", after: "chased the market" }]);
  });

  it("lists a moved tag, a moved category and a changed source", () => {
    const tags = saved.categories.find((c) => c.id === "news")!.tags;
    const v2 = { categories: [...saved.categories].reverse().map((c) => (c.id === "news" ? { ...c, src: "playbook.md §4", tags: [...tags].reverse() } : c)) };
    const lines = taxonomyDiff(saved, v2);
    expect(lines.map((l) => l.item)).toEqual(["News: source", "News: tag order", "Category order"]);
    expect(lines[2]!.after).toBe([...v1.categories].reverse().map((c) => c.label).join(", "));
  });

  it("an added tag shows its scope and setup model", () => {
    const v2 = edit("setups", (c) => ({ ...c, tags: [...c.tags, { value: "new setup", description: "Sample", model: "slq", models: ["slq"] }] }));
    expect(taxonomyDiff(v1, v2)).toEqual([{ kind: "added", item: "Setups / new setup", after: "Sample · used on SLQ · setup of SLQ" }]);
  });

  it("titles a taxonomy block", () => {
    expect(diffForDocs(taxonomyVersionTitle(1, 2), [])).toBe("### Taxonomy: version 1 → 2\n\nNo changes.");
  });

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
