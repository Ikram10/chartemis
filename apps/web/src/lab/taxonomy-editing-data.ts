/**
 * Taxonomy editing lab data (Phase 3C-ii, Checkpoint A). Version 1 is today's taxonomy constants (v3.5) with a
 * lineage on every tag, as a saved version has (Q103). The sample draft carries labelled sample edits
 * only: no wording in it is a trading rule. The lab's version 1 stays current, so the approved screens
 * and the fixture trades don't change.
 */

import {
  automaticFailsFor,
  defaultTaxonomyContent,
  diffForDocs,
  MODEL_IDS,
  taxonomyDiff,
  taxonomyVersionLabel,
  taxonomyVersionTitle,
  type TagCategory,
  type TagInUse,
  type TaxonomyContent,
} from "@chartemis/core";
import type { TaxonomyEditorProps } from "@/components/settings/taxonomy-editor";
import type { TaxonomyVersionDetailProps, TaxonomyVersionRow } from "@/components/settings/taxonomy-versions";

export const LAB_TAGS_PATH = "/lab/settings/tags";
const LAB_SOURCE = "audit_rubric.md v3.5 §4; playbook.md §8";

/** Version 1 as saved: every tag carries its lineage. */
export function labTaxonomyV1(): TaxonomyContent {
  return { categories: defaultTaxonomyContent().categories.map((c) => ({ ...c, tags: c.tags.map((t, i) => ({ ...t, lineage: `lab-${c.id}-${i + 1}` })) })) };
}

const v1Label = () => taxonomyVersionLabel({ number: 1, source: LAB_SOURCE });

/** Every model's current automatic fails and the Mistakes tag each adds (version 1 of each model). */
export const labTagsInUse = (): TagInUse[] => MODEL_IDS.flatMap((model) => automaticFailsFor(model).map((f) => ({ tag: f.mistakeTag, model })));

const edit = (content: TaxonomyContent, id: string, f: (c: TagCategory) => TagCategory): TaxonomyContent => ({ categories: content.categories.map((c) => (c.id === id ? f(c) : c)) });

/** The sample draft: one renamed tag, one edited description, one added tag. All labelled sample. */
export function sampleTaxonomyDraft(): TaxonomyContent {
  let d = labTaxonomyV1();
  d = edit(d, "news", (c) => ({
    ...c,
    tags: [...c.tags.map((t) => (t.value === "no news" ? { ...t, value: "no news (sample rename)" } : t)), { value: "sample tag", description: "Sample tag for the lab, not a rule." }],
  }));
  d = edit(d, "poi", (c) => ({ ...c, tags: c.tags.map((t) => (t.value === "empty leg" ? { ...t, description: `${t.description} Sample edit for the lab, not a rule.` } : t)) }));
  return d;
}

/** A draft publishing would refuse: `wrong trigger` narrowed off Traditional SMC, whose fail adds it (Q55 in reverse). */
export function refusedTaxonomyDraft(): TaxonomyContent {
  return edit(labTaxonomyV1(), "mistakes", (c) => ({ ...c, tags: c.tags.map((t) => (t.value === "wrong trigger" ? { ...t, models: ["slq", "smc 2.0"] } : t)) }));
}

export type LabDraft = "sample" | "refused";

export function labTaxonomyEditorProps(draft: LabDraft, publishOpen = false): TaxonomyEditorProps {
  return {
    basePath: LAB_TAGS_PATH,
    base: { number: 1, label: v1Label(), content: labTaxonomyV1() },
    draft: draft === "sample" ? sampleTaxonomyDraft() : refusedTaxonomyDraft(),
    inUse: labTagsInUse(),
    publishOpen,
  };
}

/** The Versions tab: version 1 (current) and the sample version 2, labelled as never published. */
export function labTaxonomyVersions(): TaxonomyVersionRow[] {
  return [
    { number: 2, label: taxonomyVersionLabel({ number: 2, source: "", basedOn: { number: 1, source: LAB_SOURCE } }), published: "2026-11-24", changeNote: "Sample: one tag renamed, one description edited, one tag added.", current: false, sample: true },
    { number: 1, label: v1Label(), published: "2026-11-24", changeNote: "Seeded from audit rubric v3.5 §4 and playbook §8", current: true },
  ];
}

export function labTaxonomyVersion(number: number): TaxonomyVersionDetailProps | null {
  const v1 = labTaxonomyV1();
  if (number === 1) {
    return { basePath: LAB_TAGS_PATH, number: 1, label: v1Label(), published: "2026-11-24", changeNote: "Seeded from audit rubric v3.5 §4 and playbook §8", current: true, content: v1, compare: null };
  }
  if (number !== 2) return null;
  const v2 = sampleTaxonomyDraft();
  const lines = taxonomyDiff(v1, v2);
  return {
    basePath: LAB_TAGS_PATH,
    number: 2,
    label: taxonomyVersionLabel({ number: 2, source: "", basedOn: { number: 1, source: LAB_SOURCE } }),
    published: "2026-11-24",
    changeNote: "Sample: one tag renamed, one description edited, one tag added.",
    current: false,
    sample: true,
    content: v2,
    compare: { from: v1Label(), lines, markdown: diffForDocs(taxonomyVersionTitle(1, 2), lines) },
  };
}
