import type { GradeSnapshot } from "@chartemis/core";

const RULE_KINDS = ["check", "hard", "info"];
const RESULTS = ["met", "missed", "na", "undecided"];

/**
 * A stored snapshot's groups (schema 1) as Discipline and rule figures read them: each group's id,
 * title, whether it is a graded section, and each rule's id, text, kind and result. Null when any of
 * it is missing, so an unreadable grade is left out rather than read wrong (non-negotiable 3).
 */
export function sectionsOf(groups: unknown): GradeSnapshot["groups"] | null {
  if (!Array.isArray(groups)) return null;
  for (const g of groups as unknown[]) {
    const x = g as { id?: unknown; title?: unknown; graded?: unknown; rules?: unknown };
    if (typeof x?.id !== "string" || typeof x.title !== "string" || typeof x.graded !== "boolean" || !Array.isArray(x.rules)) return null;
    for (const r of x.rules as unknown[]) {
      const y = r as { id?: unknown; text?: unknown; kind?: unknown; result?: unknown };
      if (typeof y?.id !== "string" || typeof y.text !== "string" || !RULE_KINDS.includes(y.kind as string) || !RESULTS.includes(y.result as string)) return null;
    }
  }
  // Checked above for every field read (`sectionIn`, `ruleStats`, the Models report, the radar's titles).
  return groups as GradeSnapshot["groups"];
}

/**
 * The same groups for the Models figures, which use only the ids, the graded flag and the results: a
 * damaged title or wording never drops the decisions beside it. A result that can't be read counts as
 * undecided, so its section is left out rather than read as kept. Null when the ids or rules are missing.
 */
export function usableSectionsOf(groups: unknown): GradeSnapshot["groups"] | null {
  if (!Array.isArray(groups)) return null;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const out: unknown[] = [];
  for (const g of groups as unknown[]) {
    const x = g as { id?: unknown; title?: unknown; graded?: unknown; rules?: unknown };
    if (typeof x?.id !== "string" || !Array.isArray(x.rules) || !x.rules.every((r) => typeof (r as { id?: unknown })?.id === "string")) return null;
    out.push({
      ...x,
      title: text(x.title),
      graded: x.graded === true,
      rules: (x.rules as { text?: unknown; result?: unknown }[]).map((r) => ({ ...r, text: text(r.text), result: RESULTS.includes(r.result as string) ? r.result : "undecided" })),
    });
  }
  return out as unknown as GradeSnapshot["groups"];
}

/** R as graded: a finite number or null (no R); undefined when it is anything else, so unreadable. */
export const gradedR = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** A stored score (sections or rules kept of those that applied), or null when it can't be read. */
export function scoreIn(score: unknown): { passed: number; total: number } | null {
  const s = score as { passed?: unknown; total?: unknown } | null;
  return s && typeof s === "object" && Number.isInteger(s.passed) && Number.isInteger(s.total) ? { passed: s.passed as number, total: s.total as number } : null;
}
