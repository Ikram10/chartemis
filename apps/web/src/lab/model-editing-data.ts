/**
 * Model editing lab data (Phase 3C, Checkpoint A). The lab's version 1 stays pinned to rubric v3.4
 * (Q102). The SLQ sample draft carries labelled sample edits only: no wording in it is a trading rule.
 */

import { defaultStrategyContent, defaultTaxonomyContent, diffForDocs, versionDiff, versionLabel, versionTitle, type StrategyContent } from "@chartemis/core";
import type { ModelEditorProps } from "@/components/models/model-editor";
import type { VersionDetailProps } from "@/components/models/version-detail";
import { MODEL_ID } from "./trade-page-data";
import { reviewsOn, strategyBySlug, STRATEGY_VERSIONS, type ModelSlug } from "./models-data";

const LAB_SOURCE = "audit_rubric.md v3.4 §1";

/** Version 1 as the lab shows it (the seeded content, labelled with the pinned rubric). */
function labBase(slug: ModelSlug) {
  const s = strategyBySlug(slug)!;
  const v1 = STRATEGY_VERSIONS.find((v) => v.id === s.currentVersionId)!;
  return { number: v1.version, label: versionLabel({ number: v1.version, source: LAB_SOURCE }), content: defaultStrategyContent(MODEL_ID[s.name]) };
}

/** The SLQ sample draft: star II with a labelled sample sentence, and one sample checklist group. */
export function sampleSlqDraft(): StrategyContent {
  const v1 = defaultStrategyContent("slq");
  return {
    ...v1,
    criteria: { ...v1.criteria, 2: `${v1.criteria[2]} Sample edit for the lab, not a rule.` },
    checklist: [
      {
        title: "Sample group",
        rules: [
          { title: "Sample rule checked on every trade", scope: "always" },
          { title: "Sample rule checked on losers", scope: "loser" },
        ],
      },
    ],
  };
}

/** The editor in the lab: SLQ with the sample draft; the other models with an unchanged draft. */
export function labEditorProps(slug: ModelSlug, publishOpen = false): ModelEditorProps {
  const s = strategyBySlug(slug)!;
  const base = labBase(slug);
  return {
    slug,
    model: MODEL_ID[s.name],
    name: s.name,
    basePath: "/lab/strategies",
    base,
    draft: slug === "slq" ? sampleSlqDraft() : base.content,
    taxonomy: defaultTaxonomyContent(),
    publishOpen,
  };
}

/** SLQ version 1, and version 2 as it would read once the sample draft is published (a lab sample, not published). */
export function labVersionDetail(slug: ModelSlug, number: number): VersionDetailProps | null {
  if (slug !== "slq" || (number !== 1 && number !== 2)) return null;
  const s = strategyBySlug(slug)!;
  const base = labBase(slug);
  if (number === 1) {
    return {
      slug,
      name: s.name,
      basePath: "/lab/strategies",
      number: 1,
      label: base.label,
      published: "2026-11-18",
      changeNote: "Seeded from audit rubric v3.4 §1",
      current: true,
      reviews: reviewsOn(s.currentVersionId),
      content: base.content,
      compare: null,
    };
  }
  const v2 = sampleSlqDraft();
  const lines = versionDiff(base.content, v2);
  return {
    slug,
    name: s.name,
    basePath: "/lab/strategies",
    number: 2,
    label: versionLabel({ number: 2, source: "", basedOn: { number: 1, source: LAB_SOURCE } }),
    published: "2026-11-24",
    changeNote: "Sample: star II reworded and a sample checklist group added.",
    // Never published: version 1 stays current in the lab (the fixture reviews are graded on it).
    current: false,
    reviews: 0,
    sample: true,
    content: v2,
    compare: { from: base.label, lines, markdown: diffForDocs(versionTitle(v2, 1, 2), lines) },
  };
}
