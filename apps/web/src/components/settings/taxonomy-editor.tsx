"use client";

import {
  diffForDocs,
  isTaxonomyUnchanged,
  LOCKED_CATEGORIES,
  MODEL_LABELS,
  TAXONOMY_LIMITS,
  taxonomyDiff,
  taxonomyProblems,
  taxonomyVersionTitle,
  type Tag,
  type TagInUse,
  type TagScope,
  type TaxonomyContent,
} from "@chartemis/core";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Lock, Plus, Trash2, TriangleAlert } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { dateWords, focusSoon, move, useLeaveGuard, useSaveShortcut, type EditorResult } from "@/components/editing/editing";
import { PublishDialogFrame, type PublishResult } from "@/components/models/publish-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FormIssue } from "@/lib/accounts/model";
import { Field, Pick } from "./form-parts";

export interface TaxonomyEditorProps {
  /** `/lab/settings/tags` in the lab, `/settings/tags` in the app. */
  readonly basePath: string;
  /** The published version the draft was copied from, and its label, e.g. "Version 1 · rubric v3.5". */
  readonly base: { readonly number: number; readonly label: string; readonly content: TaxonomyContent };
  /** The draft as saved (or a fresh copy of `base`). */
  readonly draft: TaxonomyContent;
  /** The Mistakes tags the models' current automatic fails add (Q18): kept by name, and in scope (Q55). */
  readonly inUse: readonly TagInUse[];
  /** Opens the publish dialog on load (a lab route). */
  readonly publishOpen?: boolean;
  /** UK date the saved draft was started; null when nothing is saved yet (the first Save starts it). */
  readonly draftStarted?: string | null;
  /** Absent in the lab: nothing is saved. */
  readonly actions?: {
    readonly save: (content: TaxonomyContent) => Promise<EditorResult>;
    readonly publish: (content: TaxonomyContent, note: string) => Promise<PublishResult>;
    readonly discard: () => Promise<EditorResult>;
  };
}

const SCOPES: readonly TagScope[] = ["slq", "smc", "smc 2.0", "discretion"];
const SCOPE_LABEL = (s: TagScope) => (s === "discretion" ? "Discretion" : MODEL_LABELS[s]);
/** One wording for "no scope listed", here and on the Categories tab and version pages. */
export const ALL_SCOPES = "All models and discretion";
const SETUP_OPTIONS = SCOPES.map((s) => ({ value: s, label: SCOPE_LABEL(s) }));

interface TagState {
  readonly key: string;
  readonly value: string;
  readonly description: string;
  readonly aliases?: readonly string[];
  readonly model?: TagScope;
  readonly pick?: Tag["pick"];
  /** null = every model the category applies to. */
  readonly models: readonly TagScope[] | null;
  readonly lineage?: string;
}
interface CategoryState {
  readonly key: string;
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly src: string;
  readonly models: readonly TagScope[] | null;
  readonly tags: readonly TagState[];
}

/** Keys from position, so the server and the browser render the same ids (focus targets depend on them). */
function toState(c: TaxonomyContent): CategoryState[] {
  return c.categories.map((cat, ci) => ({
    key: `c${ci}`,
    id: cat.id,
    label: cat.label,
    description: cat.description ?? "",
    src: cat.src,
    models: cat.models ?? null,
    tags: cat.tags.map((t, ti) => ({
      key: `t${ci}-${ti}`,
      value: t.value,
      description: t.description ?? "",
      aliases: t.aliases,
      model: t.model,
      pick: t.pick,
      models: t.models ?? null,
      lineage: t.lineage,
    })),
  }));
}

function toContent(s: readonly CategoryState[]): TaxonomyContent {
  return {
    categories: s.map((c) => ({
      id: c.id,
      label: c.label.trim(),
      src: c.src,
      ...(c.description.trim() ? { description: c.description.trim() } : {}),
      ...(c.models ? { models: c.models } : {}),
      tags: c.tags.map((t) => ({
        value: t.value.trim(),
        ...(t.description.trim() ? { description: t.description.trim() } : {}),
        ...(t.aliases?.length ? { aliases: t.aliases } : {}),
        ...(t.model ? { model: t.model } : {}),
        ...(t.pick ? { pick: t.pick } : {}),
        ...(t.models ? { models: t.models } : {}),
        ...(t.lineage ? { lineage: t.lineage } : {}),
      })),
    })),
  };
}

type EditorIssue = FormIssue & {
  /** Blocks saving too (the database refuses it); otherwise only publishing. */
  readonly blocksSave: boolean;
  /** The category the field sits in, so a collapsed category opens to show it. */
  readonly catKey: string;
};

type Ids = {
  catName: (k: string) => string;
  catScope: (k: string) => string;
  tagName: (k: string) => string;
  tagScope: (k: string) => string;
  tagSetup: (k: string) => string;
  move: (k: string, dir: "up" | "down") => string;
  addTag: (k: string) => string;
  addCategory: string;
};

/** Field-level problems, so each sits under its own field. Mirrors core `taxonomyProblems` and save_taxonomy_draft. */
function editorIssues(s: readonly CategoryState[], ids: Ids): EditorIssue[] {
  const issues: EditorIssue[] = [];
  const seenCats = new Set<string>();
  s.forEach((c, ci) => {
    if (c.id in LOCKED_CATEGORIES) return;
    const err = (field: string, message: string, blocksSave: boolean) => issues.push({ field, level: "error", message, blocksSave, catKey: c.key });
    const name = c.label.trim();
    const where = name || `Category ${ci + 1}`;
    if (!name) err(ids.catName(c.key), `Category ${ci + 1} needs a name.`, true);
    else if (seenCats.has(name.toLowerCase())) err(ids.catName(c.key), `${where}: another category has this name.`, true);
    seenCats.add(name.toLowerCase());
    if (c.models && c.models.length === 0) err(ids.catScope(c.key), `${where}: tick at least one model.`, true);
    const seenTags = new Set<string>();
    c.tags.forEach((t, ti) => {
      const v = t.value.trim();
      if (!v) err(ids.tagName(t.key), `${where}, tag ${ti + 1} needs a name.`, true);
      else if (seenTags.has(v.toLowerCase())) err(ids.tagName(t.key), `${where}: two tags are called “${v}”.`, true);
      seenTags.add(v.toLowerCase());
      if (t.models && t.models.length === 0) err(ids.tagScope(t.key), `${where} / ${v || `tag ${ti + 1}`}: tick at least one model.`, true);
      if (c.id === "setups" && !t.model) err(ids.tagSetup(t.key), `${where} / ${v || `tag ${ti + 1}`}: choose the model the setup belongs to.`, false);
    });
  });
  return issues;
}

/** A new category's key: never shown, set once, unique (core CATEGORY_KEY). */
const newCategoryId = (taken: readonly string[]) => {
  let n = 1;
  while (taken.includes(`custom${n}`)) n++;
  return `custom${n}`;
};

/** Which models carry it: every box ticked = every model (stored as none listed). */
function ScopePicker({
  id,
  legend,
  value,
  onChange,
  issue,
  lockedOn = [],
}: {
  id: string;
  legend: string;
  value: readonly TagScope[] | null;
  onChange: (v: readonly TagScope[] | null) => void;
  issue?: FormIssue;
  /** Models an automatic fail adds the tag on (Q55 in reverse): kept ticked. */
  lockedOn?: readonly TagScope[];
}) {
  const ticked = value ?? SCOPES;
  return (
    <fieldset id={id} tabIndex={-1} aria-describedby={issue ? `${id}-issue` : `${id}-hint`} className="flex flex-col gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <legend className="type-label mb-1.5 text-muted-foreground">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {SCOPES.map((s) => {
          const boxId = `${id}-${s.replace(/\W+/g, "-")}`;
          return (
            <label key={s} htmlFor={boxId} className="type-body inline-flex items-center gap-2">
              <Checkbox
                id={boxId}
                checked={ticked.includes(s)}
                disabled={lockedOn.includes(s) && ticked.includes(s)}
                aria-invalid={issue ? true : undefined}
                onCheckedChange={(on) => {
                  const next = SCOPES.filter((x) => (x === s ? on : ticked.includes(x)));
                  onChange(next.length === SCOPES.length ? null : next);
                }}
              />
              {SCOPE_LABEL(s)}
            </label>
          );
        })}
      </div>
      {issue ? (
        <span id={`${id}-issue`} className="type-label inline-flex items-center gap-1 text-ochre">
          <TriangleAlert aria-hidden strokeWidth={2} className="size-3" />
          {issue.message}
        </span>
      ) : (
        <span id={`${id}-hint`} className="type-label text-muted-foreground">
          {value === null ? `${ALL_SCOPES}.` : `Only ${value.map(SCOPE_LABEL).join(", ") || "none"}.`}
          {lockedOn.length ? ` Kept on ${lockedOn.map(SCOPE_LABEL).join(", ")}: an automatic fail there adds this tag.` : ""}
        </span>
      )}
    </fieldset>
  );
}

/** Q110: which models a kept category or tag applies to is set by the playbook, so it shows read only. */
function FixedScope({ id, text }: { id: string; text: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="type-label text-muted-foreground">Used on</span>
      <span id={id} tabIndex={-1} className="type-body inline-flex min-h-9 items-center gap-1.5 outline-none">
        <Lock aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-muted-foreground" />
        {text}
        <span className="type-label text-muted-foreground">· set by the playbook</span>
      </span>
    </div>
  );
}

const scopeList = (models: readonly TagScope[] | null) => (models ? models.map(SCOPE_LABEL).join(", ") : ALL_SCOPES);

const linkClass = "rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The draft editor for the taxonomy (Phase 3C-ii, Q98): categories and their tags, each with a
 * description and the models that carry it. Model, Execution Window and Session stay read only
 * (core LOCKED_CATEGORIES). A Mistakes tag an automatic fail adds keeps its name (Q108–Q109).
 * A renamed tag keeps its identity across versions (Q103). Publishing shows the diff and needs a
 * change note. The lab passes no actions.
 */
export function TaxonomyEditor({ basePath, base, draft, inUse, publishOpen = false, draftStarted, actions }: TaxonomyEditorProps) {
  const uid = useId();
  const ids = useMemo<Ids>(
    () => ({
      catName: (k) => `${uid}-cat-${k}-name`,
      catScope: (k) => `${uid}-cat-${k}-scope`,
      tagName: (k) => `${uid}-tag-${k}-name`,
      tagScope: (k) => `${uid}-tag-${k}-scope`,
      tagSetup: (k) => `${uid}-tag-${k}-setup`,
      move: (k, dir) => `${uid}-move-${k}-${dir}`,
      addTag: (k) => `${uid}-add-tag-${k}`,
      addCategory: `${uid}-add-category`,
    }),
    [uid],
  );
  const [state, setState] = useState<CategoryState[]>(() => toState(draft));
  const [saved, setSaved] = useState<TaxonomyContent>(draft);
  const [checked, setChecked] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(publishOpen);
  const [discarding, setDiscarding] = useState(false);
  const [removingCategory, setRemovingCategory] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ catKey: string; index: number; tag: TagState } | null>(null);
  /** Tags whose "Used on" picker is open although they are used on every model. */
  const [limiting, setLimiting] = useState<ReadonlySet<string>>(new Set());
  /** Categories shown open: at first, those the draft changes. */
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    const st = toState(draft);
    return new Set(
      st.filter((c) => {
        const before = base.content.categories.find((b) => b.id === c.id);
        const after = draft.categories.find((d) => d.id === c.id)!;
        return !before || taxonomyDiff({ categories: [before] }, { categories: [after] }).length > 0;
      }).map((c) => c.key),
    );
  });
  /** Categories whose empty description field is shown. */
  const [describing, setDescribing] = useState<ReadonlySet<string>>(new Set());
  const openCategory = (key: string) => setOpen((x) => (x.has(key) ? x : new Set(x).add(key)));
  const [trigger, setTrigger] = useState<"save" | "publish">("publish");
  const alertRef = useRef<HTMLDivElement>(null);
  const keyCount = useRef(0);
  const newKey = (p: string) => `${p}n${++keyCount.current}`;

  const content = toContent(state);
  const issues = editorIssues(state, ids);
  const issue = (field: string) => (checked ? issues.find((i) => i.field === field) : undefined);
  const problems = taxonomyProblems(content, inUse, base.content);
  const dirty = !isTaxonomyUnchanged(saved, content);
  const lines = taxonomyDiff(base.content, content);
  const noChanges = lines.length === 0;
  const failTags = new Set(inUse.map((u) => u.tag));
  /** A publish problem that names a fail's Mistakes tag points at that tag's (or the category's) "Used on". */
  const problemField = (p: string): { field: string; catKey: string } | undefined => {
    const tag = /the Mistakes tag "(.+?)" is added by an automatic fail/.exec(p)?.[1];
    const cat = state.find((c) => c.id === "mistakes");
    const t = cat?.tags.find((x) => x.value.trim() === tag);
    if (!tag || !cat) return undefined;
    return t && t.models !== null ? { field: ids.tagScope(t.key), catKey: cat.key } : { field: ids.catScope(cat.key), catKey: cat.key };
  };
  const diffFor = (c: CategoryState) => {
    const before = base.content.categories.find((b) => b.id === c.id);
    const after = content.categories.find((x) => x.id === c.id)!;
    return before ? taxonomyDiff({ categories: [before] }, { categories: [after] }).length : null;
  };
  const baseLineages = new Set(base.content.categories.flatMap((c) => c.tags.flatMap((t) => (t.lineage ? [t.lineage] : []))));
  useLeaveGuard(dirty);

  const update = (fn: (s: CategoryState[]) => CategoryState[], say = "") => {
    setState(fn);
    setStatus(say);
    if (!say) setUndo(null);
  };
  const setCategory = (key: string, patch: Partial<CategoryState>) => update((s) => s.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  const setTag = (catKey: string, tagKey: string, patch: Partial<TagState>) =>
    update((s) => s.map((c) => (c.key === catKey ? { ...c, tags: c.tags.map((t) => (t.key === tagKey ? { ...t, ...patch } : t)) } : c)));

  const ready = (action: "save" | "publish") => {
    setChecked(true);
    setTrigger(action);
    const blocking = action === "save" ? issues.filter((i) => i.blocksSave) : issues;
    if (blocking.length) {
      setOpen((x) => new Set([...x, ...blocking.map((i) => i.catKey)]));
      setStatus(`${blocking.length === 1 ? "One thing" : `${blocking.length} things`} to fix before ${action === "save" ? "saving" : "publishing"}.`);
      focusSoon(blocking[0]!.field);
      return false;
    }
    if (action === "publish" && problems.length) {
      setOpen((x) => new Set([...x, ...problems.flatMap((p) => problemField(p)?.catKey ?? [])]));
      setStatus(`${problems.length === 1 ? "One thing" : `${problems.length} things`} to fix before publishing.`);
      requestAnimationFrame(() => alertRef.current?.focus());
      return false;
    }
    return true;
  };

  const save = async () => {
    if (!ready("save")) return;
    if (!actions) {
      setSaved(content);
      setStatus("Lab preview: nothing is saved.");
      return;
    }
    setBusy(true);
    const result = await actions.save(content);
    setBusy(false);
    if (result.ok) setSaved(content);
    setStatus(result.ok ? "Draft saved." : result.message);
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useSaveShortcut(saveRef);

  const moved = (itemKey: string, to: number, last: number, what: string, dir: "up" | "down") => {
    const atEnd = (dir === "up" && to === 0) || (dir === "down" && to === last);
    if (atEnd && last > 0) focusSoon(ids.move(itemKey, dir === "up" ? "down" : "up"));
    return `${what} moved to position ${to + 1}.`;
  };

  const removeCategory = (key: string) => {
    const ci = state.findIndex((c) => c.key === key);
    const c = state[ci]!;
    const next = state.slice(ci + 1).find((x) => !(x.id in LOCKED_CATEGORIES)) ?? state.slice(0, ci).reverse().find((x) => !(x.id in LOCKED_CATEGORIES));
    update((s) => s.filter((x) => x.key !== key), `Category ${c.label.trim() || ci + 1} removed.`);
    setUndo(null);
    setRemovingCategory(null);
    focusSoon(next ? ids.catName(next.key) : ids.addCategory);
  };

  const removeTag = (c: CategoryState, ti: number) => {
    const t = c.tags[ti]!;
    const next = c.tags[ti + 1] ?? c.tags[ti - 1];
    update((s) => s.map((x) => (x.key === c.key ? { ...x, tags: x.tags.filter((y) => y.key !== t.key) } : x)), `Tag ${t.value.trim() || ti + 1} removed.`);
    setUndo({ catKey: c.key, index: ti, tag: t });
    focusSoon(next ? ids.tagName(next.key) : ids.addTag(c.key));
  };

  const shownIssues = checked ? (trigger === "save" ? issues.filter((i) => i.blocksSave) : issues) : [];
  const messages: { key: string; text: string; field?: string }[] = shownIssues.length
    ? shownIssues.map((i) => ({ key: i.field, text: i.message, field: i.field }))
    : checked && trigger === "publish"
      ? problems.map((p) => ({ key: p, text: `${p.charAt(0).toUpperCase()}${p.slice(1)}.`, field: problemField(p)?.field }))
      : [];
  const categoryToRemove = state.find((c) => c.key === removingCategory);
  const editable = state.filter((c) => !(c.id in LOCKED_CATEGORIES));

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="type-body flex items-center gap-1.5 text-muted-foreground">
        <Link href={basePath as Route} className={linkClass}>
          Tags
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <span aria-current="page" className="text-foreground">
          Edit
        </span>
      </nav>

      <section aria-labelledby="taxonomy-editor-title" className="card-surface sticky top-4 z-10 flex flex-col gap-3 p-5 shadow-md">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="taxonomy-editor-title" className="text-xl font-semibold">
            Edit tags and categories
          </h2>
          <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Draft · not used for tagging</span>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" onClick={() => setDiscarding(true)} disabled={busy}>
              <Trash2 aria-hidden strokeWidth={1.5} />
              Discard draft
            </Button>
            <Button variant="outline" onClick={save} disabled={busy} title="Save draft (Ctrl+S)">
              Save draft
            </Button>
            <Button
              onClick={() => {
                if (ready("publish")) setPublishing(true);
              }}
              disabled={busy || noChanges}
              aria-describedby={noChanges ? `${uid}-no-changes` : undefined}
            >
              Publish…
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="type-body text-muted-foreground">
            Based on {base.label.charAt(0).toLowerCase()}
            {base.label.slice(1)}. Publishing makes it version {base.number + 1}; every model and discretion trade uses the same tags, and trades keep the tags they were given.
            {draftStarted ? ` Draft started ${dateWords(draftStarted)}.` : actions ? " Nothing is saved yet: the first Save starts the draft." : ""}
            {noChanges ? <span id={`${uid}-no-changes`}> No changes to publish yet.</span> : null}
          </p>
          <div className="flex items-center gap-2">
            <p role="status" className="type-label text-muted-foreground">
              {status}
              {undo ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-1"
                  onClick={() => {
                    const u = undo;
                    update((s) => s.map((x) => (x.key === u.catKey ? { ...x, tags: [...x.tags.slice(0, u.index), u.tag, ...x.tags.slice(u.index)] } : x)), "Tag restored.");
                    setUndo(null);
                    focusSoon(ids.tagName(u.tag.key));
                  }}
                >
                  Undo
                </Button>
              ) : null}
            </p>
            {dirty ? <span className="type-label rounded-sm border border-border px-2 py-0.5 text-muted-foreground">Unsaved changes</span> : null}
          </div>
        </div>
      </section>

      {messages.length ? (
        <div
          ref={alertRef}
          tabIndex={-1}
          aria-labelledby={`${uid}-problems`}
          role="group"
          className="type-body flex flex-col gap-1 rounded-md bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-4 py-3 text-ochre outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <p id={`${uid}-problems`} className="inline-flex items-center gap-1.5 font-medium">
            <TriangleAlert aria-hidden strokeWidth={2} className="size-4" />
            {messages.length === 1 ? "One thing" : `${messages.length} things`} to fix before {trigger === "save" ? "saving" : "publishing"}
          </p>
          <ul className="list-disc pl-5">
            {messages.map((m) => (
              <li key={m.key}>
                {m.field ? (
                  <button type="button" className="rounded-sm text-left underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => {
                      const cat = issues.find((i) => i.field === m.field)?.catKey ?? problemField(m.text.charAt(0).toLowerCase() + m.text.slice(1))?.catKey;
                      if (cat) openCategory(cat);
                      focusSoon(m.field!);
                    }}>
                    {m.text}
                  </button>
                ) : (
                  m.text
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ol className="flex flex-col gap-4">
        {state.map((c, ci) => {
          const locked = LOCKED_CATEGORIES[c.id];
          // Stable ids from the category key: the screen captures name their files by section.
          const titleId = `taxonomy-cat-${c.id}-title`;
          const shownName = c.label.trim() || `Category ${ci + 1}`;
          const isOpen = open.has(c.key);
          const changes = locked ? 0 : diffFor(c);
          const bodyId = `${uid}-cat-${c.key}-body`;
          const header = (
            <h3 id={titleId} className="type-card-title">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={bodyId}
                onClick={() => setOpen((x) => (x.has(c.key) ? new Set([...x].filter((k) => k !== c.key)) : new Set(x).add(c.key)))}
                className="inline-flex items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronDown aria-hidden strokeWidth={1.5} className={`size-4 transition-transform motion-reduce:transition-none ${isOpen ? "" : "-rotate-90"}`} />
                {shownName}
                <span className="type-label font-normal text-muted-foreground">
                  {c.tags.length} {c.tags.length === 1 ? "tag" : "tags"}
                </span>
              </button>
            </h3>
          );
          if (locked) {
            return (
              <li key={c.key}>
                <section aria-labelledby={titleId} className="card-surface flex flex-col gap-3 p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    {header}
                    <span className="type-label inline-flex items-center gap-1 text-muted-foreground">
                      <Lock aria-hidden strokeWidth={1.5} className="size-3" />
                      Read only: this category {locked}.
                    </span>
                  </div>
                  {isOpen ? (
                    <ul id={bodyId} aria-label={`${c.label} tags`} className="flex flex-wrap gap-2">
                      {c.tags.map((t) => (
                        <li key={t.key} className="type-label rounded-sm border border-(--control-border) px-2 py-0.5" title={c.id === "model" ? t.value : undefined}>
                          {c.id === "model" ? SCOPE_LABEL(t.value as TagScope) : t.value}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              </li>
            );
          }
          const editIndex = editable.findIndex((x) => x.key === c.key);
          const last = editable.length - 1;
          const required = c.id === "setups" || c.id === "mistakes";
          const moveTo = (dir: "up" | "down") => {
            const target = editable[editIndex + (dir === "up" ? -1 : 1)]!;
            const to = state.findIndex((x) => x.key === target.key);
            update((s) => move(s, ci, to), moved(c.key, editIndex + (dir === "up" ? -1 : 1), last, "Category", dir));
          };
          const showDescription = c.description !== "" || describing.has(c.key);
          return (
            <li key={c.key}>
              <section aria-labelledby={titleId} className="card-surface flex flex-col gap-4 p-5">
                <div className="flex flex-wrap items-center gap-3">
                  {header}
                  {changes === null ? (
                    <span className="type-label rounded-sm border border-(--control-border) px-1.5 py-0.5 text-muted-foreground">New</span>
                  ) : changes > 0 ? (
                    <span className="type-label rounded-sm border border-(--control-border) px-1.5 py-0.5 text-muted-foreground">
                      {changes} {changes === 1 ? "change" : "changes"}
                    </span>
                  ) : null}
                  <span className="ml-auto flex items-center gap-2">
                    <Button id={ids.move(c.key, "up")} variant="outline" size="icon" aria-label={`Move ${shownName} up`} disabled={editIndex === 0} onClick={() => moveTo("up")}>
                      <ArrowUp aria-hidden strokeWidth={1.5} />
                    </Button>
                    <Button id={ids.move(c.key, "down")} variant="outline" size="icon" aria-label={`Move ${shownName} down`} disabled={editIndex === last} onClick={() => moveTo("down")}>
                      <ArrowDown aria-hidden strokeWidth={1.5} />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Remove ${shownName}`}
                      disabled={required}
                      title={required ? `Every taxonomy keeps its ${c.label} category.` : undefined}
                      onClick={() => (c.tags.length || c.label.trim() ? setRemovingCategory(c.key) : removeCategory(c.key))}
                    >
                      <Trash2 aria-hidden strokeWidth={1.5} />
                    </Button>
                  </span>
                </div>
                {isOpen ? (
                  <div id={bodyId} className="flex flex-col gap-4">
                    <Field id={ids.catName(c.key)} label="Category name" issue={issue(ids.catName(c.key))} required hint={required ? `Every taxonomy keeps its ${c.label} category, so it can’t be removed.` : undefined}>
                      <Input id={ids.catName(c.key)} value={c.label} maxLength={TAXONOMY_LIMITS.label} onChange={(e) => setCategory(c.key, { label: e.target.value.replace(/[\r\n]+/g, " ") })} className="h-9" />
                    </Field>
                    {showDescription ? (
                      <Field id={`${ids.catName(c.key)}-description`} label="Description" hint={`Shown with the tags · ${c.description.length} of ${TAXONOMY_LIMITS.description}`}>
                        <Textarea id={`${ids.catName(c.key)}-description`} value={c.description} maxLength={TAXONOMY_LIMITS.description} onChange={(e) => setCategory(c.key, { description: e.target.value })} rows={2} />
                      </Field>
                    ) : (
                      <Button
                        variant="ghost"
                        className="self-start"
                        onClick={() => {
                          setDescribing((x) => new Set(x).add(c.key));
                          focusSoon(`${ids.catName(c.key)}-description`);
                        }}
                      >
                        <Plus aria-hidden strokeWidth={1.5} />
                        Add description
                      </Button>
                    )}
                    {changes === null ? (
                      <ScopePicker id={ids.catScope(c.key)} legend="Used on" value={c.models} onChange={(models) => setCategory(c.key, { models })} issue={issue(ids.catScope(c.key))} />
                    ) : (
                      <FixedScope id={ids.catScope(c.key)} text={scopeList(c.models)} />
                    )}

                    <div className="flex flex-col gap-2">
                      <p className="type-label text-muted-foreground">
                        Tags · {c.tags.length}
                        {c.id === "setups" ? " · a setup is used on the model it belongs to" : ""}
                      </p>
                      {c.tags.length ? (
                        <ol className="flex flex-col">
                          {c.tags.map((t, ti) => {
                            const tLast = c.tags.length - 1;
                            const v = t.value.trim();
                            const tLabel = `tag ${ti + 1}${v ? `, ${v}` : ""}`;
                            // Q108–Q109: a fail adds this exact name, so a kept fail tag can't be renamed or removed.
                            const baseValue = c.id === "mistakes" && t.lineage !== undefined && baseLineages.has(t.lineage) ? base.content.categories.find((b) => b.id === "mistakes")?.tags.find((b) => b.lineage === t.lineage)?.value : undefined;
                            const failTag = baseValue !== undefined && failTags.has(baseValue);
                            // Q110: a kept tag keeps its models, its setup's model and its pick group.
                            const kept = t.lineage !== undefined && (base.content.categories.find((b) => b.id === c.id)?.tags.some((b) => b.lineage === t.lineage) ?? false);
                            const stays = failTag || t.pick !== undefined;
                            const setTags = (fn: (tags: readonly TagState[]) => TagState[], say: string) => update((s) => s.map((x) => (x.key === c.key ? { ...x, tags: fn(x.tags) } : x)), say);
                            const notes = [t.pick ? `Pick group: ${t.pick.group}${t.pick.required ? " (one required)" : ""}` : null, t.aliases?.length ? `Older names: ${t.aliases.join(", ")}` : null].filter(Boolean);
                            return (
                              <li key={t.key} className="flex flex-col gap-3 border-t border-border py-4 first:border-t-0 first:pt-1">
                                <div className="flex flex-wrap items-start gap-2 [&>button]:mt-[22px]">
                                  {failTag ? (
                                    <div className="flex min-w-48 flex-1 flex-col gap-1.5">
                                      <span className="type-label text-muted-foreground">Tag {ti + 1}</span>
                                      <span id={ids.tagName(t.key)} tabIndex={-1} className="type-body inline-flex h-9 items-center gap-1.5 outline-none">
                                        <Lock aria-hidden strokeWidth={1.5} className="size-3.5 text-muted-foreground" />
                                        {t.value}
                                        <span className="type-label text-muted-foreground">· added by an automatic fail, so it keeps this name</span>
                                      </span>
                                    </div>
                                  ) : (
                                    <Field id={ids.tagName(t.key)} label={`Tag ${ti + 1}`} className="min-w-48 flex-1" issue={issue(ids.tagName(t.key))} required>
                                      <Input id={ids.tagName(t.key)} value={t.value} maxLength={TAXONOMY_LIMITS.value} onChange={(e) => setTag(c.key, t.key, { value: e.target.value.replace(/[\r\n]+/g, " ") })} className="h-9" />
                                    </Field>
                                  )}
                                  {c.id === "setups" && kept ? (
                                    <div className="flex w-44 flex-col gap-1.5">
                                      <span className="type-label text-muted-foreground">Setup of</span>
                                      <span className="type-body inline-flex h-9 items-center gap-1.5">
                                        <Lock aria-hidden strokeWidth={1.5} className="size-3.5 text-muted-foreground" />
                                        {t.model ? SCOPE_LABEL(t.model) : "—"}
                                      </span>
                                    </div>
                                  ) : c.id === "setups" ? (
                                    <Field id={ids.tagSetup(t.key)} label="Setup of" className="w-44" issue={issue(ids.tagSetup(t.key))} required>
                                      <Pick id={ids.tagSetup(t.key)} value={t.model ?? ""} options={SETUP_OPTIONS} onChange={(model) => setTag(c.key, t.key, { model })} />
                                    </Field>
                                  ) : null}
                                  <Button id={ids.move(t.key, "up")} variant="outline" size="icon" aria-label={`Move ${tLabel} up`} disabled={ti === 0} onClick={() => setTags((tags) => move(tags, ti, ti - 1), moved(t.key, ti - 1, tLast, "Tag", "up"))}>
                                    <ArrowUp aria-hidden strokeWidth={1.5} />
                                  </Button>
                                  <Button id={ids.move(t.key, "down")} variant="outline" size="icon" aria-label={`Move ${tLabel} down`} disabled={ti === tLast} onClick={() => setTags((tags) => move(tags, ti, ti + 1), moved(t.key, ti + 1, tLast, "Tag", "down"))}>
                                    <ArrowDown aria-hidden strokeWidth={1.5} />
                                  </Button>
                                  <Button variant="outline" size="icon" aria-label={`Remove ${tLabel}`} disabled={stays} title={failTag ? "Added by an automatic fail, so it stays." : t.pick ? `In the ${t.pick.group} pick group, so it stays.` : undefined} onClick={() => removeTag(c, ti)}>
                                    <Trash2 aria-hidden strokeWidth={1.5} />
                                  </Button>
                                </div>
                                <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
                                  <Field id={`${ids.tagName(t.key)}-description`} label="Description" className="min-w-0">
                                    <Textarea
                                      id={`${ids.tagName(t.key)}-description`}
                                      value={t.description}
                                      maxLength={TAXONOMY_LIMITS.description}
                                      rows={1}
                                      onChange={(e) => setTag(c.key, t.key, { description: e.target.value })}
                                      className="field-sizing-content max-h-36 min-h-9 resize-none"
                                    />
                                  </Field>
                                  {c.id === "setups" ? (
                                    <div className="flex flex-col gap-1.5">
                                      <span className="type-label text-muted-foreground">Used on</span>
                                      <span className="type-body inline-flex h-9 items-center">{t.model ? `${SCOPE_LABEL(t.model)} trades` : "Choose the setup's model"}</span>
                                    </div>
                                  ) : kept ? (
                                    <FixedScope id={ids.tagScope(t.key)} text={t.models ? scopeList(t.models) : c.models ? "Every model this category is used on" : ALL_SCOPES} />
                                  ) : t.models !== null || limiting.has(t.key) ? (
                                    <ScopePicker id={ids.tagScope(t.key)} legend="Used on" value={t.models} onChange={(models) => setTag(c.key, t.key, { models })} issue={issue(ids.tagScope(t.key))} />
                                  ) : (
                                    <div className="flex flex-col gap-1.5">
                                      <span className="type-label text-muted-foreground">Used on</span>
                                      <span className="type-body flex h-9 items-center gap-2">
                                        {c.models ? "Every model this category is used on" : ALL_SCOPES}
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          aria-label={`Limit ${tLabel} to some models`}
                                          onClick={() => {
                                            setLimiting((x) => new Set(x).add(t.key));
                                            focusSoon(`${ids.tagScope(t.key)}-slq`);
                                          }}
                                        >
                                          Limit
                                        </Button>
                                      </span>
                                    </div>
                                  )}
                                </div>
                                {notes.length ? <p className="type-label text-muted-foreground">{notes.join(" · ")} · set by the playbook</p> : null}
                              </li>
                            );
                          })}
                        </ol>
                      ) : (
                        <p className="type-label text-muted-foreground">No tags in this category yet.</p>
                      )}
                      <Button
                        id={ids.addTag(c.key)}
                        variant="ghost"
                        className="self-start"
                        onClick={() => {
                          const key = newKey("t");
                          update((s) => s.map((x) => (x.key === c.key ? { ...x, tags: [...x.tags, { key, value: "", description: "", models: null }] } : x)));
                          focusSoon(ids.tagName(key));
                        }}
                      >
                        <Plus aria-hidden strokeWidth={1.5} />
                        Add tag{c.label.trim() ? ` to ${c.label.trim()}` : ""}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </section>
            </li>
          );
        })}
      </ol>

      <Button
        id={ids.addCategory}
        variant="outline"
        className="self-start"
        onClick={() => {
          const key = newKey("c");
          update((s) => [...s, { key, id: newCategoryId(s.map((x) => x.id)), label: "", description: "", src: "", models: null, tags: [] }]);
          openCategory(key);
          focusSoon(ids.catName(key));
        }}
      >
        <Plus aria-hidden strokeWidth={1.5} />
        Add category
      </Button>

      <PublishDialogFrame
        open={publishing}
        onOpenChange={setPublishing}
        title={`Publish taxonomy version ${base.number + 1}`}
        description={`Changes against ${base.label}. Once published, version ${base.number + 1} is locked and every model uses it; version ${base.number} stays as it is.`}
        next={base.number + 1}
        lines={lines}
        markdown={diffForDocs(taxonomyVersionTitle(base.number, base.number + 1), lines)}
        notePlaceholder="What changed and why, e.g. a News tag renamed to match the playbook."
        blocked={issues.length > 0 || problems.length > 0}
        onPublish={actions ? (note) => actions.publish(content, note) : undefined}
      />

      <Dialog open={categoryToRemove !== undefined} onOpenChange={(o) => (o ? null : setRemovingCategory(null))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {categoryToRemove?.label.trim() ? `“${categoryToRemove.label.trim()}”` : "this category"}?</DialogTitle>
            <DialogDescription>
              {categoryToRemove?.tags.length
                ? `Its ${categoryToRemove.tags.length === 1 ? "tag goes" : `${categoryToRemove.tags.length} tags go`} with it. The published version keeps ${categoryToRemove.tags.length === 1 ? "it" : "them"} until you publish this draft.`
                : "The published version keeps it until you publish this draft."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Keep category</DialogClose>
            <Button variant="outline" onClick={() => categoryToRemove && removeCategory(categoryToRemove.key)}>
              <Trash2 aria-hidden strokeWidth={1.5} />
              Remove category
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={discarding} onOpenChange={setDiscarding}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Discard this draft?</DialogTitle>
            <DialogDescription>
              {noChanges
                ? `It has no changes from ${base.label.split(" · ")[0]}, so nothing is lost. Published versions stay as they are.`
                : `Your changes since ${base.label.split(" · ")[0]} are deleted. Published versions stay as they are. This can’t be undone.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Keep editing</DialogClose>
            <Button
              variant="outline"
              disabled={busy}
              onClick={async () => {
                if (!actions) {
                  setState(toState(base.content));
                  setSaved(base.content);
                  setDiscarding(false);
                  setUndo(null);
                  setStatus("Lab preview: the draft is back to the published version. Nothing is saved.");
                  return;
                }
                setBusy(true);
                const result = await actions.discard();
                setBusy(false);
                setDiscarding(false);
                setStatus(result.ok ? "Draft discarded." : result.message);
              }}
            >
              <Trash2 aria-hidden strokeWidth={1.5} />
              Discard draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
