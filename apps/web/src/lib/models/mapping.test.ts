import { defaultStrategyContent, defaultTaxonomyContent, MODEL_IDS, RUBRIC_CRITERIA, tagsForModel } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { labModelView, taxonomyFor } from "@/lab/models-data";
import { appModelView, savedModels, seedRows, strategyContent, ukDate, type ModelRows } from "./mapping";
import { MODEL_SLUGS, modelOfSlug } from "./slugs";

const SEEDED = "2026-11-24T13:05:00Z";

/** A saved tag without its lineage (Q103), to compare with the constants. */
const withoutLineage = <T extends { lineage?: string }>(t: T): Omit<T, "lineage"> => {
  const { lineage, ...rest } = t;
  void lineage;
  return rest;
};

describe("models mapping (Phase 3B)", () => {
  it("the seeded rows map back to exactly the core constants", () => {
    const saved = savedModels(seedRows(SEEDED))!;
    expect(saved.models.map((m) => [m.slug, m.model, m.name])).toEqual([
      ["slq", "slq", "SLQ"],
      ["traditional-smc", "smc", "Traditional SMC"],
      ["smc-2-0", "smc 2.0", "SMC 2.0"],
    ]);
    for (const m of saved.models) expect(m.content).toEqual(defaultStrategyContent(m.model));
    // Saved tags carry their lineage (Q103); otherwise the taxonomy is the constants.
    expect(saved.taxonomy.categories.every((c) => c.tags.every((t) => typeof t.lineage === "string"))).toBe(true);
    expect({ categories: saved.taxonomy.categories.map((c) => ({ ...c, tags: c.tags.map(withoutLineage) })) }).toEqual(defaultTaxonomyContent());
  });

  it("nothing seeded yet gives null, so the loader seeds", () => {
    const empty: ModelRows = { strategies: [], versions: [], criteria: [], fails: [], groups: [], rules: [], taxonomyVersions: [], categories: [], tags: [] };
    expect(savedModels(empty)).toBeNull();
  });

  it("the current version is the highest published number, and older versions are listed newest first", () => {
    const rows = seedRows(SEEDED);
    const v2 = { ...rows.versions[0]!, id: "slq-v2", number: 2, published_at: "2026-11-30T09:00:00Z", change_note: "Star II reworded", based_on_id: "seed-slq-v1" };
    const withV2: ModelRows = {
      ...rows,
      versions: [...rows.versions, v2],
      criteria: [...rows.criteria, ...rows.criteria.filter((c) => c.version_id === "seed-slq-v1").map((c) => ({ ...c, version_id: "slq-v2", criterion: c.star === 2 ? "New star II" : c.criterion }))],
      fails: [...rows.fails, ...rows.fails.filter((f) => f.version_id === "seed-slq-v1").map((f) => ({ ...f, version_id: "slq-v2" }))],
    };
    const slq = savedModels(withV2)!.models[0]!;
    expect(slq.current.number).toBe(2);
    // An edit says what it came from (Q104), even when its draft copied version 1's source (before 0013).
    const view = appModelView(slq, savedModels(withV2)!.taxonomy);
    expect(view.versionLabel).toBe("Version 2 · edited from version 1 (rubric v3.5)");
    expect(view.versions.rows.map((r) => r.cells)).toEqual([
      ["—", "Star II reworded"],
      ["v3.5", "Seeded from audit rubric v3.5 §1"],
    ]);
    expect(slq.versions.map((v) => v.number)).toEqual([2, 1]);
    expect(slq.content.criteria[2]).toBe("New star II");
    // Version 1 is untouched (non-negotiable 3).
    expect(strategyContent("slq", "seed-slq-v1", withV2).criteria[2]).toBe(RUBRIC_CRITERIA.slq[2]);
  });

  it("version 3 names version 2; a parent that isn't among the published rows names nothing", () => {
    const rows = seedRows(SEEDED);
    const v1 = rows.versions[0]!;
    const copy = (id: string) => rows.criteria.filter((c) => c.version_id === v1.id).map((c) => ({ ...c, version_id: id }));
    const v2 = { ...v1, id: "slq-v2", number: 2, source: "", based_on_id: v1.id };
    const v3 = { ...v1, id: "slq-v3", number: 3, source: "", based_on_id: "slq-v2" };
    const three: ModelRows = { ...rows, versions: [...rows.versions, v2, v3], criteria: [...rows.criteria, ...copy("slq-v2"), ...copy("slq-v3")] };
    expect(appModelView(savedModels(three)!.models[0]!, savedModels(three)!.taxonomy).versionLabel).toBe("Version 3 · edited from version 2");
    const orphan: ModelRows = { ...rows, versions: [...rows.versions, { ...v3, number: 2, based_on_id: "not-published" }], criteria: [...rows.criteria, ...copy("slq-v3")] };
    expect(appModelView(savedModels(orphan)!.models[0]!, savedModels(orphan)!.taxonomy).versionLabel).toBe("Version 2");
  });

  it("a missing star or an unknown value fails loudly instead of showing a wrong rubric", () => {
    const rows = seedRows(SEEDED);
    expect(() => strategyContent("slq", "seed-slq-v1", { ...rows, criteria: rows.criteria.filter((c) => !(c.version_id === "seed-slq-v1" && c.star === 3)) })).toThrow(/no star 3/);
    expect(() => strategyContent("slq", "seed-slq-v1", { ...rows, fails: [{ version_id: "seed-slq-v1", key: "made-up", label: "x", mistake_tag: "x", sort: 9 }] })).toThrow(/automatic fail/);
  });

  it("publish dates are UK calendar dates", () => {
    expect(ukDate("2026-11-24T23:30:00Z")).toBe("2026-11-24");
    expect(ukDate("2026-07-01T23:30:00Z")).toBe("2026-07-02");
  });
});

describe("the real detail view before any trade", () => {
  const saved = savedModels(seedRows(SEEDED))!;
  const view = (i: number) => appModelView(saved.models[i]!, saved.taxonomy);

  it("shows the saved rubric and fails with no figures", () => {
    const slq = view(0);
    expect(slq.versionLabel).toBe("Version 1 · rubric v3.5");
    expect(slq.stats).toBeNull();
    expect(slq.trades).toBeNull();
    expect(slq.stars.map((s) => s.criterion)).toEqual([1, 2, 3, 4, 5].map((n) => RUBRIC_CRITERIA.slq[n as 1]));
    expect(slq.stars.every((s) => s.follow === null)).toBe(true);
    expect(view(1).fails.map((f) => f.key)).toEqual(["no-dxy-confirmation", "wrong-trigger"]);
    expect(slq.app).toBe(true);
    expect(slq.basePath).toBe("/models");
  });

  it("version 1's note says where it was seeded from", () => {
    expect(view(0).versions).toEqual({
      headers: ["Rubric", "Change note"],
      rows: [{ id: "seed-slq-v1", number: 1, current: true, published: "2026-11-24", cells: ["v3.5", "Seeded from audit rubric v3.5 §1"], reviews: 0, href: "/models/slq/version/1" }],
    });
  });

  it("the taxonomy and setups match the lab's for every model", () => {
    MODEL_SLUGS.forEach((slug, i) => {
      const shown = view(i).taxonomy.map((c) => ({ ...c, tags: c.tags.map(withoutLineage) }));
      expect(shown).toEqual(taxonomyFor(slug));
      const facts = view(i).facts;
      expect({ ...facts, setups: facts.setups.map(withoutLineage) }).toEqual(labModelView(slug).facts);
      expect(shown).toEqual(tagsForModel(defaultTaxonomyContent(), modelOfSlug(slug)).map((c) => ({ id: c.id, label: c.label, tags: c.tags })));
    });
    expect(MODEL_IDS).toHaveLength(3);
  });
});
