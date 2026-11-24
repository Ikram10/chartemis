/**
 * What changed between two versions (Q98): publishing shows these lines, and `diffForDocs` turns them
 * into a Markdown block to copy into docs/trading and the claude.ai Trading project, so the app and
 * the docs stay the same rules.
 */

import { RUBRIC_STARS } from "../config/rubric";
import type { Tag, TagCategory } from "../config/taxonomy";
import { modelLabel, type StrategyContent, type TaxonomyContent } from "./content";

export interface DiffLine {
  readonly kind: "added" | "removed" | "changed";
  /** What the line is about, e.g. "Star II — Liquidity & DXY" or "Mistakes / market chased: description". */
  readonly item: string;
  readonly before?: string;
  readonly after?: string;
}

const NONE = "—";
const text = (v: unknown): string => {
  if (v === undefined || v === null || v === "") return NONE;
  if (Array.isArray(v)) return v.length ? v.join(", ") : NONE;
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v);
};

function changed(lines: DiffLine[], item: string, before: unknown, after: unknown): void {
  const b = text(before);
  const a = text(after);
  if (b !== a) lines.push({ kind: "changed", item, before: b, after: a });
}

/** Lines that differ between two versions of the same model. */
export function versionDiff(older: StrategyContent, newer: StrategyContent): DiffLine[] {
  if (older.model !== newer.model) throw new RangeError("versions of different models");
  const lines: DiffLine[] = [];

  for (const s of RUBRIC_STARS) changed(lines, `Star ${s.numeral} — ${s.name}`, older.criteria[s.star], newer.criteria[s.star]);

  for (const f of older.automaticFails) {
    const next = newer.automaticFails.find((n) => n.key === f.key);
    if (!next) lines.push({ kind: "removed", item: `Automatic fail: ${f.label}`, before: `${f.label} (adds ${f.mistakeTag})` });
    else {
      changed(lines, `Automatic fail ${f.key}: label`, f.label, next.label);
      changed(lines, `Automatic fail ${f.key}: Mistakes tag`, f.mistakeTag, next.mistakeTag);
    }
  }
  for (const f of newer.automaticFails) {
    if (!older.automaticFails.some((o) => o.key === f.key)) lines.push({ kind: "added", item: `Automatic fail: ${f.label}`, after: `${f.label} (adds ${f.mistakeTag})` });
  }

  const key = (title: string) => title.trim().toLowerCase();
  for (const g of older.checklist) {
    const next = newer.checklist.find((n) => key(n.title) === key(g.title));
    if (!next) {
      lines.push({ kind: "removed", item: `Checklist group: ${g.title}`, before: g.rules.map((r) => `${r.title} (${r.scope})`).join("; ") || NONE });
      continue;
    }
    for (const r of g.rules) {
      const nr = next.rules.find((x) => key(x.title) === key(r.title));
      if (!nr) lines.push({ kind: "removed", item: `Checklist ${g.title}: ${r.title}`, before: `${r.title} (${r.scope})` });
      else changed(lines, `Checklist ${g.title}: ${r.title} — applies to`, r.scope, nr.scope);
    }
    for (const r of next.rules) {
      if (!g.rules.some((x) => key(x.title) === key(r.title))) lines.push({ kind: "added", item: `Checklist ${next.title}: ${r.title}`, after: `${r.title} (${r.scope})` });
    }
  }
  for (const g of newer.checklist) {
    if (!older.checklist.some((o) => key(o.title) === key(g.title))) {
      lines.push({ kind: "added", item: `Checklist group: ${g.title}`, after: g.rules.map((r) => `${r.title} (${r.scope})`).join("; ") || NONE });
    }
  }
  return lines;
}

const pickText = (t: Tag) => (t.pick ? `${t.pick.group}${t.pick.required ? " (required)" : ""}` : undefined);

function tagChanges(lines: DiffLine[], where: string, a: Tag, b: Tag): void {
  changed(lines, `${where}: description`, a.description, b.description);
  changed(lines, `${where}: older names`, a.aliases, b.aliases);
  changed(lines, `${where}: setup of`, a.model, b.model);
  changed(lines, `${where}: pick group`, pickText(a), pickText(b));
  changed(lines, `${where}: models`, a.models, b.models);
}

function categoryChanges(lines: DiffLine[], a: TagCategory, b: TagCategory): void {
  changed(lines, `${a.label}: name`, a.label, b.label);
  changed(lines, `${b.label}: description`, a.description, b.description);
  changed(lines, `${b.label}: models`, a.models, b.models);
  for (const t of a.tags) {
    const next = b.tags.find((n) => n.value === t.value);
    if (!next) lines.push({ kind: "removed", item: `${b.label} / ${t.value}`, before: t.description ?? t.value });
    else tagChanges(lines, `${b.label} / ${t.value}`, t, next);
  }
  for (const t of b.tags) {
    if (!a.tags.some((o) => o.value === t.value)) lines.push({ kind: "added", item: `${b.label} / ${t.value}`, after: t.description ?? t.value });
  }
}

/** Lines that differ between two taxonomy versions. Categories match by id, tags by value. */
export function taxonomyDiff(older: TaxonomyContent, newer: TaxonomyContent): DiffLine[] {
  const lines: DiffLine[] = [];
  for (const c of older.categories) {
    const next = newer.categories.find((n) => n.id === c.id);
    if (!next) lines.push({ kind: "removed", item: `Category: ${c.label}`, before: c.tags.map((t) => t.value).join(", ") || NONE });
    else categoryChanges(lines, c, next);
  }
  for (const c of newer.categories) {
    if (!older.categories.some((o) => o.id === c.id)) lines.push({ kind: "added", item: `Category: ${c.label}`, after: c.tags.map((t) => t.value).join(", ") || NONE });
  }
  return lines;
}

const KIND_LABEL = { added: "Added", removed: "Removed", changed: "Changed" } as const;

/** A Markdown block for the docs and the Trading project. An empty diff says so. */
export function diffForDocs(title: string, lines: readonly DiffLine[]): string {
  const out = [`### ${title}`, ""];
  if (lines.length === 0) return [...out, "No changes."].join("\n");
  for (const l of lines) {
    out.push(`- **${KIND_LABEL[l.kind]}** ${l.item}`);
    if (l.before !== undefined) out.push(`  - Before: ${l.before}`);
    if (l.after !== undefined) out.push(`  - After: ${l.after}`);
  }
  return out.join("\n");
}

/** The title for a model version's block, e.g. "SLQ: version 1 → 2". */
export const versionTitle = (content: StrategyContent, from: number, to: number) => `${modelLabel(content.model)}: version ${from} → ${to}`;
