/**
 * What changed between two versions (Q98): publishing shows these lines, and `diffForDocs` turns them
 * into a Markdown block to copy into docs/trading and the claude.ai Trading project, so the app and
 * the docs stay the same rules.
 */

import { MODEL_LABELS, RUBRIC_STARS } from "../config/rubric";
import type { Tag, TagCategory } from "../config/taxonomy";
import { modelLabel, OUTCOME_SCOPE_LABELS, type ChecklistRule, type StrategyContent, type TaxonomyContent } from "./content";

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
  if (Array.isArray(v)) return v.length ? v.join(", ") : "none listed";
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v);
};

function changed(lines: DiffLine[], item: string, before: unknown, after: unknown): void {
  const b = text(before);
  const a = text(after);
  if (b !== a) lines.push({ kind: "changed", item, before: b, after: a });
}

/** The relative order of the items both lists share, by key. */
const commonOrder = (list: readonly string[], other: readonly string[]) => list.filter((k) => other.includes(k));

/**
 * Lines that differ between two versions of the same model. Groups and rules are matched by title
 * ignoring case, so a case-only rename is a "changed" line, and a move is a "changed order" line:
 * a draft is unchanged only when nothing at all differs. Values are the labels the app shows.
 */
export function versionDiff(older: StrategyContent, newer: StrategyContent): DiffLine[] {
  if (older.model !== newer.model) throw new RangeError("versions of different models");
  const lines: DiffLine[] = [];

  for (const s of RUBRIC_STARS) changed(lines, `Star ${s.numeral} — ${s.name}`, older.criteria[s.star], newer.criteria[s.star]);

  const failText = (f: { label: string; mistakeTag: string }) => `${f.label} (adds ${f.mistakeTag})`;
  for (const f of older.automaticFails) {
    const next = newer.automaticFails.find((n) => n.key === f.key);
    if (!next) lines.push({ kind: "removed", item: `Automatic fail: ${f.label}`, before: failText(f) });
    else {
      changed(lines, `Automatic fail "${f.label}": label`, f.label, next.label);
      changed(lines, `Automatic fail "${f.label}": Mistakes tag`, f.mistakeTag, next.mistakeTag);
    }
  }
  for (const f of newer.automaticFails) {
    if (!older.automaticFails.some((o) => o.key === f.key)) lines.push({ kind: "added", item: `Automatic fail: ${f.label}`, after: failText(f) });
  }

  const key = (title: string) => title.trim().toLowerCase();
  const ruleText = (r: ChecklistRule) => `${r.title} (${OUTCOME_SCOPE_LABELS[r.scope]})`;
  const titled = <T extends { title: string }>(keys: readonly string[], items: readonly T[]) => keys.map((k) => items.find((x) => key(x.title) === k)!.title).join(", ");
  for (const g of older.checklist) {
    const next = newer.checklist.find((n) => key(n.title) === key(g.title));
    if (!next) {
      lines.push({ kind: "removed", item: `Checklist group: ${g.title}`, before: g.rules.map(ruleText).join("; ") || NONE });
      continue;
    }
    changed(lines, `Checklist group ${g.title}: title`, g.title, next.title);
    for (const r of g.rules) {
      const nr = next.rules.find((x) => key(x.title) === key(r.title));
      if (!nr) lines.push({ kind: "removed", item: `Checklist ${next.title}: ${r.title}`, before: ruleText(r) });
      else {
        changed(lines, `Checklist ${next.title}: ${r.title} — title`, r.title, nr.title);
        changed(lines, `Checklist ${next.title}: ${nr.title} — applies to`, OUTCOME_SCOPE_LABELS[r.scope], OUTCOME_SCOPE_LABELS[nr.scope]);
      }
    }
    for (const r of next.rules) {
      if (!g.rules.some((x) => key(x.title) === key(r.title))) lines.push({ kind: "added", item: `Checklist ${next.title}: ${r.title}`, after: ruleText(r) });
    }
    const before = commonOrder(g.rules.map((r) => key(r.title)), next.rules.map((r) => key(r.title)));
    const after = commonOrder(next.rules.map((r) => key(r.title)), g.rules.map((r) => key(r.title)));
    if (before.join("\n") !== after.join("\n")) lines.push({ kind: "changed", item: `Checklist ${next.title}: rule order`, before: titled(before, g.rules), after: titled(after, next.rules) });
  }
  for (const g of newer.checklist) {
    if (!older.checklist.some((o) => key(o.title) === key(g.title))) {
      lines.push({ kind: "added", item: `Checklist group: ${g.title}`, after: g.rules.map(ruleText).join("; ") || NONE });
    }
  }
  const groupsBefore = commonOrder(older.checklist.map((g) => key(g.title)), newer.checklist.map((g) => key(g.title)));
  const groupsAfter = commonOrder(newer.checklist.map((g) => key(g.title)), older.checklist.map((g) => key(g.title)));
  if (groupsBefore.join("\n") !== groupsAfter.join("\n")) {
    lines.push({ kind: "changed", item: "Checklist group order", before: titled(groupsBefore, older.checklist), after: titled(groupsAfter, newer.checklist) });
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

const scopeName = (m: string) => (m === "discretion" ? "Discretion" : (MODEL_LABELS as Record<string, string>)[m] ?? m);

/** An added tag in full: what it means and, where they apply, which models carry it and whose setup it is. */
const addedTagText = (t: Tag) =>
  [t.description ?? t.value, t.models ? `used on ${t.models.map(scopeName).join(", ")}` : null, t.model ? `setup of ${scopeName(t.model)}` : null].filter(Boolean).join(" · ");

/** How a tag is matched across versions: by its lineage when it has one (Q103), else by its name. */
const tagKey = (t: Tag) => t.lineage ?? `value:${t.value}`;

interface Named {
  readonly key: string;
  readonly name: string;
}

function orderLine(lines: DiffLine[], item: string, older: readonly Named[], newer: readonly Named[]): void {
  const before = commonOrder(older.map((x) => x.key), newer.map((x) => x.key));
  const after = commonOrder(newer.map((x) => x.key), older.map((x) => x.key));
  if (before.join("\n") === after.join("\n")) return;
  const named = (keys: readonly string[], list: readonly Named[]) => keys.map((k) => list.find((x) => x.key === k)!.name).join(", ");
  lines.push({ kind: "changed", item, before: named(before, older), after: named(after, newer) });
}

function categoryChanges(lines: DiffLine[], a: TagCategory, b: TagCategory): void {
  changed(lines, `${a.label}: name`, a.label, b.label);
  changed(lines, `${b.label}: description`, a.description, b.description);
  changed(lines, `${b.label}: source`, a.src, b.src);
  changed(lines, `${b.label}: models`, a.models, b.models);
  for (const t of a.tags) {
    const next = b.tags.find((n) => tagKey(n) === tagKey(t));
    if (!next) {
      lines.push({ kind: "removed", item: `${b.label} / ${t.value}`, before: t.description ?? t.value });
      continue;
    }
    changed(lines, `${b.label} / ${t.value}: name`, t.value, next.value);
    tagChanges(lines, `${b.label} / ${next.value}`, t, next);
  }
  for (const t of b.tags) {
    if (!a.tags.some((o) => tagKey(o) === tagKey(t))) lines.push({ kind: "added", item: `${b.label} / ${t.value}`, after: addedTagText(t) });
  }
  const tags = (c: TagCategory) => c.tags.map((t) => ({ key: tagKey(t), name: t.value }));
  orderLine(lines, `${b.label}: tag order`, tags(a), tags(b));
}

/**
 * Lines that differ between two taxonomy versions. Categories match by key; tags by lineage (Q103),
 * so a rename is one "name" line, or by name where a version has no lineage. A move is an order line,
 * so a draft is unchanged only when nothing at all differs.
 */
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
  const cats = (t: TaxonomyContent) => t.categories.map((c) => ({ key: c.id, name: c.label }));
  orderLine(lines, "Category order", cats(older), cats(newer));
  return lines;
}

const KIND_LABEL = { added: "Added", removed: "Removed", changed: "Changed" } as const;

/**
 * A value inside its bullet. A multi-line value (a criterion typed over several lines) goes in an
 * indented fenced block, so its lines can't turn into list items or headings of their own.
 */
function bulletValue(label: string, value: string): string[] {
  if (!value.includes("\n")) return [`  - ${label}: ${value}`];
  const fence = value.includes("```") ? "~~~~" : "```";
  return [`  - ${label}:`, `    ${fence}text`, ...value.split("\n").map((line) => `    ${line}`), `    ${fence}`];
}

/** A Markdown block for the docs and the Trading project. An empty diff says so. */
export function diffForDocs(title: string, lines: readonly DiffLine[]): string {
  const out = [`### ${title}`, ""];
  if (lines.length === 0) return [...out, "No changes."].join("\n");
  for (const l of lines) {
    out.push(`- **${KIND_LABEL[l.kind]}** ${l.item.replace(/\s*\n\s*/g, " ")}`);
    if (l.before !== undefined) out.push(...bulletValue("Before", l.before));
    if (l.after !== undefined) out.push(...bulletValue("After", l.after));
  }
  return out.join("\n");
}

/** The title for a model version's block, e.g. "SLQ: version 1 → 2". */
export const versionTitle = (content: StrategyContent, from: number, to: number) => `${modelLabel(content.model)}: version ${from} → ${to}`;

/** The title for a taxonomy version's block, e.g. "Taxonomy: version 1 → 2". */
export const taxonomyVersionTitle = (from: number, to: number) => `Taxonomy: version ${from} → ${to}`;
