import { defaultTaxonomyContent } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { parseTaxonomyContent } from "./draft-input";

const LINEAGE = "3f2b8c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b";
const one = (tag: object, category: object = {}) => ({ categories: [{ id: "news", label: "News", src: "", tags: [tag], ...category }] });

describe("parseTaxonomyContent (3C-ii)", () => {
  it("rebuilds the seeded taxonomy as it is", () => {
    const v1 = defaultTaxonomyContent();
    expect(parseTaxonomyContent(JSON.parse(JSON.stringify(v1)))).toEqual(v1);
  });

  it("keeps a lineage and trims names, descriptions and older names", () => {
    expect(parseTaxonomyContent(one({ value: " quiet ", description: " none ", aliases: [" old "], lineage: LINEAGE }))).toEqual({
      categories: [{ id: "news", label: "News", src: "", tags: [{ value: "quiet", description: "none", aliases: ["old"], lineage: LINEAGE }] }],
    });
  });

  it("refuses the wrong shape", () => {
    for (const bad of [
      null,
      { categories: "x" },
      { categories: [], extra: 1 },
      one({ value: "x", colour: "red" }),
      one({ value: "x", lineage: "not-a-uuid" }),
      one({ value: "x", models: ["ict"] }),
      one({ value: "x", model: "ict" }),
      one({ value: "x", aliases: Array.from({ length: 11 }, (_, i) => `a${i}`) }),
      one({ value: "x", pick: { group: "g" } }),
      one({ value: "x".repeat(101) }),
      one({ value: "x" }, { id: "1bad" }),
      one({ value: "x" }, { tags: "x" }),
      { categories: Array.from({ length: 41 }, (_, i) => ({ id: `c${i}`, label: `C${i}`, tags: [] })) },
    ]) {
      expect(parseTaxonomyContent(bad)).toBeNull();
    }
  });
});
