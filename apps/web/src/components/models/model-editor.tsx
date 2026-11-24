"use client";

import {
  A_PLUS_MODIFIER,
  A_PLUS_PROFILE_ANCHOR,
  AUTOMATIC_FAILS,
  DXY_DIRECTION_CHECK,
  isUnchanged,
  OUTCOME_SCOPE_LABELS,
  OUTCOME_SCOPES,
  RATING_SCALE,
  RUBRIC_STARS,
  RUBRIC_VERSION,
  strategyProblems,
  type AutomaticFailId,
  type ModelId,
  type OutcomeScope,
  type StarNumber,
  type StrategyContent,
  type TaxonomyContent,
} from "@chartemis/core";
import { ArrowDown, ArrowUp, ChevronRight, Lock, Plus, Trash2, TriangleAlert } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Field, Pick } from "@/components/settings/form-parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { FormIssue } from "@/lib/accounts/model";
import type { ModelSlug } from "@/lib/models/slugs";
import { ModelIcon } from "./model-icon";
import { PublishDialog, type PublishResult } from "./publish-dialog";

/** What an action returns to the editor: done, or a message the user can act on. */
export type EditorResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

export interface ModelEditorProps {
  readonly slug: ModelSlug;
  readonly model: ModelId;
  readonly name: string;
  /** `/lab/strategies` in the lab, `/models` in the app. */
  readonly basePath: string;
  /** The published version the draft was copied from, and its label, e.g. "Version 1 · rubric v3.5". */
  readonly base: { readonly number: number; readonly label: string; readonly content: StrategyContent };
  /** The draft as saved (or a fresh copy of `base`). */
  readonly draft: StrategyContent;
  /** The latest published taxonomy: fails pick their Mistakes tag from it (Q18, Q100). */
  readonly taxonomy: TaxonomyContent;
  /** Opens the publish dialog on load (a lab route). */
  readonly publishOpen?: boolean;
  /** UK date the saved draft was started; null when nothing is saved yet (the first Save starts it). */
  readonly draftStarted?: string | null;
  /** Absent in the lab: nothing is saved. */
  readonly actions?: {
    readonly save: (content: StrategyContent) => Promise<EditorResult>;
    readonly publish: (content: StrategyContent, note: string) => Promise<PublishResult>;
    readonly discard: () => Promise<EditorResult>;
  };
}

const SCOPE_OPTIONS = OUTCOME_SCOPES.map((s) => ({ value: s, label: OUTCOME_SCOPE_LABELS[s] }));
/** The `rubric_criteria.criterion` column limit. */
const CRITERION_MAX = 2000;
const UNSAVED = "You have unsaved changes to this draft. Leave without saving?";

interface FailState {
  readonly on: boolean;
  readonly label: string;
  readonly mistakeTag: string;
}
interface RuleState {
  readonly key: string;
  readonly title: string;
  readonly scope: OutcomeScope;
}
interface GroupState {
  readonly key: string;
  readonly title: string;
  readonly rules: readonly RuleState[];
}
interface EditorState {
  readonly criteria: Readonly<Record<StarNumber, string>>;
  readonly fails: Readonly<Record<AutomaticFailId, FailState>>;
  readonly groups: readonly GroupState[];
}

/** Keys from position, so the server and the browser render the same ids (focus targets depend on them). */
function toState(c: StrategyContent): EditorState {
  const fails = Object.fromEntries(
    AUTOMATIC_FAILS.map((f) => {
      const saved = c.automaticFails.find((x) => x.key === f.id);
      return [f.id, saved ? { on: true, label: saved.label, mistakeTag: saved.mistakeTag } : { on: false, label: f.label, mistakeTag: f.mistakeTag }];
    }),
  ) as Record<AutomaticFailId, FailState>;
  return {
    criteria: { ...c.criteria },
    fails,
    groups: c.checklist.map((g, gi) => ({ key: `g${gi}`, title: g.title, rules: g.rules.map((r, ri) => ({ key: `r${gi}-${ri}`, title: r.title, scope: r.scope })) })),
  };
}

function toContent(model: ModelId, s: EditorState): StrategyContent {
  return {
    model,
    criteria: Object.fromEntries(RUBRIC_STARS.map(({ star }) => [star, s.criteria[star].trim()])) as Record<StarNumber, string>,
    automaticFails: AUTOMATIC_FAILS.filter((f) => s.fails[f.id].on).map((f) => ({ key: f.id, label: s.fails[f.id].label.trim(), mistakeTag: f.mistakeTag })),
    checklist: s.groups.map((g) => ({ title: g.title.trim(), rules: g.rules.map((r) => ({ title: r.title.trim(), scope: r.scope })) })),
  };
}

type EditorIssue = FormIssue & {
  /** Blocks saving too (the table checks refuse it); otherwise only publishing. */
  readonly blocksSave: boolean;
};

type Ids = {
  star: (n: StarNumber) => string;
  failLabel: (k: AutomaticFailId) => string;
  group: (k: string) => string;
  rule: (k: string) => string;
  move: (k: string, dir: "up" | "down") => string;
  addRule: (k: string) => string;
  addGroup: string;
};

/** Field-level problems, so each can sit under its own field. Mirrors core `strategyProblems`. */
function editorIssues(s: EditorState, ids: Ids): EditorIssue[] {
  const issues: EditorIssue[] = [];
  const err = (field: string, message: string, blocksSave: boolean) => issues.push({ field, level: "error", message, blocksSave });
  // A draft may keep a blank criterion (0013); publishing needs all five.
  for (const { star, numeral } of RUBRIC_STARS) if (!s.criteria[star].trim()) err(ids.star(star), `Star ${numeral} needs a criterion.`, false);
  for (const f of AUTOMATIC_FAILS) if (s.fails[f.id].on && !s.fails[f.id].label.trim()) err(ids.failLabel(f.id), `${f.label}: give the fail a label.`, true);
  const seenGroups = new Set<string>();
  s.groups.forEach((g, gi) => {
    const where = `Group ${gi + 1}`;
    const t = g.title.trim().toLowerCase();
    if (!t) err(ids.group(g.key), `${where} needs a title.`, true);
    else if (seenGroups.has(t)) err(ids.group(g.key), `${where}: another group has this title.`, true);
    seenGroups.add(t);
    const seenRules = new Set<string>();
    g.rules.forEach((r, ri) => {
      const rt = r.title.trim().toLowerCase();
      if (!rt) err(ids.rule(r.key), `${where}, rule ${ri + 1} needs a title.`, true);
      else if (seenRules.has(rt)) err(ids.rule(r.key), `${where}, rule ${ri + 1}: another rule in the group has this title.`, true);
      seenRules.add(rt);
    });
  });
  return issues;
}

function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

const dateWords = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

function Card({ id, title, description, children, action }: { id: string; title: string; description?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={id} className="type-card-title">
            {title}
          </h2>
          {description ? <p className="type-body text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Read-only content from the rubric doc (DXY and A+, Ikram 24 Nov 2026). It comes from the current
 * doc, not from the version, so it says so.
 */
function Fixed({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-raised px-3 py-2">
      <p className="type-label inline-flex items-center gap-1 text-muted-foreground">
        <Lock aria-hidden strokeWidth={1.5} className="size-3" />
        From audit rubric {RUBRIC_VERSION} (current) · not versioned or editable
      </p>
      {children}
    </div>
  );
}

/**
 * Warns before leaving with unsaved changes: closing or reloading the tab, links on the page, and the
 * browser's Back button (a copy of the current history entry is pushed, and Back lands on it first).
 */
function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    window.history.pushState(window.history.state, "", window.location.href);
    const onPop = () => {
      if (window.confirm(UNSAVED)) {
        window.removeEventListener("popstate", onPop, true);
        window.history.back();
      } else {
        window.history.pushState(window.history.state, "", window.location.href);
      }
    };
    window.addEventListener("popstate", onPop, true);
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (!window.confirm(UNSAVED)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("popstate", onPop, true);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);
}

/**
 * The draft editor for one model (Phase 3C): the five rubric criteria, which of the three automatic
 * fails apply and the Mistakes tag each adds, and the model's own checklist (Q99). Publishing shows
 * the diff and needs a change note; the database locks the new version. The lab passes no actions.
 */
export function ModelEditor({ slug, model, name, basePath, base, draft, taxonomy, publishOpen = false, draftStarted, actions }: ModelEditorProps) {
  const uid = useId();
  const ids = useMemo<Ids>(
    () => ({
      star: (n) => `${uid}-star-${n}`,
      failLabel: (k) => `${uid}-fail-${k}-label`,
      group: (k) => `${uid}-group-${k}`,
      rule: (k) => `${uid}-rule-${k}`,
      move: (k, dir) => `${uid}-move-${k}-${dir}`,
      addRule: (k) => `${uid}-add-rule-${k}`,
      addGroup: `${uid}-add-group`,
    }),
    [uid],
  );
  const [state, setState] = useState<EditorState>(() => toState(draft));
  const [saved, setSaved] = useState<StrategyContent>(draft);
  const [checked, setChecked] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(publishOpen);
  const [discarding, setDiscarding] = useState(false);
  const [removingGroup, setRemovingGroup] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ groupKey: string; index: number; rule: RuleState } | null>(null);
  /** What ran the checks last: the list's heading names it. */
  const [trigger, setTrigger] = useState<"save" | "publish">("publish");
  const alertRef = useRef<HTMLDivElement>(null);
  const keyCount = useRef(0);
  const newKey = () => `n${++keyCount.current}`;

  const content = toContent(model, state);
  const issues = editorIssues(state, ids);
  const issue = (field: string) => (checked ? issues.find((i) => i.field === field) : undefined);
  const problems = strategyProblems(content, taxonomy);
  const dirty = !isUnchanged(saved, content);
  const noChanges = isUnchanged(base.content, content);
  useLeaveGuard(dirty);

  const update = (fn: (s: EditorState) => EditorState, say = "") => {
    setState(fn);
    setStatus(say);
    if (!say) setUndo(null);
  };

  /** Shows the problems that block this action and moves focus to the first one. False when there are any. */
  const ready = (action: "save" | "publish") => {
    setChecked(true);
    setTrigger(action);
    const blocking = action === "save" ? issues.filter((i) => i.blocksSave) : issues;
    if (blocking.length) {
      setStatus(`${blocking.length === 1 ? "One thing" : `${blocking.length} things`} to fix before ${action === "save" ? "saving" : "publishing"}.`);
      focusSoon(blocking[0]!.field);
      return false;
    }
    if (action === "publish" && problems.length) {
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Moves an item and keeps focus on it: on the other arrow when it reaches an end. */
  const moved = (itemKey: string, to: number, last: number, what: string, dir: "up" | "down") => {
    const atEnd = (dir === "up" && to === 0) || (dir === "down" && to === last);
    if (atEnd && last > 0) focusSoon(ids.move(itemKey, dir === "up" ? "down" : "up"));
    return `${what} moved to position ${to + 1}.`;
  };

  const removeGroup = (key: string) => {
    const gi = state.groups.findIndex((g) => g.key === key);
    const g = state.groups[gi]!;
    const next = state.groups[gi + 1] ?? state.groups[gi - 1];
    update((s) => ({ ...s, groups: s.groups.filter((x) => x.key !== key) }), `Group ${g.title.trim() || gi + 1} removed.`);
    setUndo(null);
    setRemovingGroup(null);
    focusSoon(next ? ids.group(next.key) : ids.addGroup);
  };

  const removeRule = (g: GroupState, ri: number) => {
    const r = g.rules[ri]!;
    const next = g.rules[ri + 1] ?? g.rules[ri - 1];
    update((s) => ({ ...s, groups: s.groups.map((x) => (x.key === g.key ? { ...x, rules: x.rules.filter((y) => y.key !== r.key) } : x)) }), `Rule ${r.title.trim() || ri + 1} removed.`);
    setUndo({ groupKey: g.key, index: ri, rule: r });
    focusSoon(next ? ids.rule(next.key) : ids.addRule(g.key));
  };

  // Field problems first: each sits under its field and links to it. The rest (none reachable from this form) are listed.
  const shownIssues = checked ? (trigger === "save" ? issues.filter((i) => i.blocksSave) : issues) : [];
  const messages: { key: string; text: string; field?: string }[] = shownIssues.length
    ? shownIssues.map((i) => ({ key: i.field, text: i.message, field: i.field }))
    : checked && trigger === "publish"
      ? problems.map((p) => ({ key: p, text: p }))
      : [];
  const groupToRemove = state.groups.find((g) => g.key === removingGroup);

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="type-body flex items-center gap-1.5 text-muted-foreground">
        <Link href={basePath as Route} className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          Models
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <Link href={`${basePath}/${slug}/rules` as Route} className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          {name}
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <span aria-current="page" className="text-foreground">
          Edit
        </span>
      </nav>

      <section aria-labelledby="editor-title" className="card-surface flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <ModelIcon slug={slug} className="size-6" />
          <h2 id="editor-title" className="text-xl font-semibold">
            Edit {name}
          </h2>
          <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Draft · not used for grading</span>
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
            Based on {base.label}. Publishing makes this version {base.number + 1}; reviews keep the version they were graded on.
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
                    update(
                      (s) => ({ ...s, groups: s.groups.map((x) => (x.key === u.groupKey ? { ...x, rules: [...x.rules.slice(0, u.index), u.rule, ...x.rules.slice(u.index)] } : x)) }),
                      "Rule restored.",
                    );
                    setUndo(null);
                    focusSoon(ids.rule(u.rule.key));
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
        <div ref={alertRef} tabIndex={-1} aria-labelledby={`${uid}-problems`} role="group" className="type-body flex flex-col gap-1 rounded-md bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-4 py-3 text-ochre outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <p id={`${uid}-problems`} className="inline-flex items-center gap-1.5 font-medium">
            <TriangleAlert aria-hidden strokeWidth={2} className="size-4" />
            {messages.length === 1 ? "One thing" : `${messages.length} things`} to fix before {trigger === "save" ? "saving" : "publishing"}
          </p>
          <ul className="list-disc pl-5">
            {messages.map((m) => (
              <li key={m.key}>
                {m.field ? (
                  <button type="button" className="rounded-sm text-left underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => document.getElementById(m.field!)?.focus()}>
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

      <Card id="editor-rubric" title="Rubric" description="One criterion per star. A star passes or fails on its criterion; the names I–V stay fixed.">
        {RUBRIC_STARS.map(({ star, numeral, name: starName }) => (
          <div key={star} className="flex flex-col gap-2">
            <Field id={ids.star(star)} label={`Star ${numeral} — ${starName}`} issue={issue(ids.star(star))} hint={`${state.criteria[star].length} of ${CRITERION_MAX}`} required>
              <Textarea
                id={ids.star(star)}
                value={state.criteria[star]}
                maxLength={CRITERION_MAX}
                // One line (Q107): a line break becomes a space, and Enter adds none.
                onChange={(e) => update((s) => ({ ...s, criteria: { ...s.criteria, [star]: e.target.value.replace(/[\r\n]+/g, " ") } }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                className="min-h-24"
                rows={3}
              />
            </Field>
            {star === 2 ? (
              <Fixed>
                <p className="type-label text-muted-foreground">DXY direction check</p>
                <ul className="type-body grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-2">
                  {DXY_DIRECTION_CHECK.map((c) => (
                    <li key={`${c.pair}-${c.direction}`}>
                      {c.pair} {c.direction} → DXY sweeps a {c.dxySweeps}
                    </li>
                  ))}
                </ul>
              </Fixed>
            ) : null}
          </div>
        ))}
        <Fixed>
          <p className="type-body">
            A+ modifier, noted in the review: {A_PLUS_MODIFIER}. Profile anchor: {A_PLUS_PROFILE_ANCHOR[model]}. Absence of the A+ modifier does not cost a star.
          </p>
        </Fixed>
      </Card>

      <Card
        id="editor-fails"
        title="Automatic fails"
        description={`A separate flag on the review, never a star. Any automatic fail makes the verdict “${RATING_SCALE["rule-break"]}”, whatever the stars, and adds its own Mistakes tag; that consequence is fixed for every version.`}
      >
        <ul className="flex flex-col">
          {AUTOMATIC_FAILS.map((f) => {
            const st = state.fails[f.id];
            const applies = f.appliesTo.includes(model);
            const switchId = `${uid}-fail-${f.id}-on`;
            const shownName = st.label.trim() || f.label;
            return (
              <li key={f.id} className="flex flex-col gap-3 border-t border-border py-4 first:border-t-0 first:pt-0">
                {!applies && !st.on ? (
                  <p className="type-body flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Lock aria-hidden strokeWidth={1.5} className="size-4" />
                      {f.label}
                    </span>
                    <span className="type-label">Not available for {name}: audit rubric §1 applies it to SLQ and SMC 2.0 only.</span>
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <Switch id={switchId} checked={st.on} onCheckedChange={(on) => update((s) => ({ ...s, fails: { ...s.fails, [f.id]: { ...s.fails[f.id], on } } }))} />
                    <label htmlFor={switchId} className="type-body font-medium">
                      {shownName}
                    </label>
                    {!st.on ? <span className="type-label text-muted-foreground">Off for this version</span> : null}
                  </div>
                )}
                {st.on ? (
                  <div className="grid gap-3 md:grid-cols-[1fr_16rem]">
                    <Field id={ids.failLabel(f.id)} label="Label" issue={issue(ids.failLabel(f.id))} required>
                      <Input
                        id={ids.failLabel(f.id)}
                        aria-label={`Label for ${f.label}`}
                        value={st.label}
                        maxLength={200}
                        onChange={(e) => update((s) => ({ ...s, fails: { ...s.fails, [f.id]: { ...s.fails[f.id], label: e.target.value } } }))}
                        className="h-9"
                      />
                    </Field>
                    <div className="flex flex-col gap-1.5">
                      <span className="type-label text-muted-foreground">Adds the Mistakes tag</span>
                      <span className="type-body inline-flex h-9 items-center gap-1.5 text-muted-foreground">
                        <Lock aria-hidden strokeWidth={1.5} className="size-3.5" />
                        {f.mistakeTag}
                      </span>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card
        id="editor-checklist"
        title="Checklist"
        description="Your own rules for this model, checked on each trade below the rubric. Each rule applies to every trade, or only to winners, losers or breakevens."
        action={
          state.groups.length ? (
            <Button
              id={ids.addGroup}
              variant="outline"
              onClick={() => {
                const key = newKey();
                update((s) => ({ ...s, groups: [...s.groups, { key, title: "", rules: [] }] }));
                focusSoon(ids.group(key));
              }}
            >
              <Plus aria-hidden strokeWidth={1.5} />
              Add group
            </Button>
          ) : undefined
        }
      >
        {state.groups.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-border p-5">
            <p className="type-body text-muted-foreground">No checklist yet. Add a group, then the rules you want to check on each {name} trade.</p>
            <Button
              id={ids.addGroup}
              variant="outline"
              onClick={() => {
                const key = newKey();
                update((s) => ({ ...s, groups: [{ key, title: "", rules: [] }] }));
                focusSoon(ids.group(key));
              }}
            >
              <Plus aria-hidden strokeWidth={1.5} />
              Add group
            </Button>
          </div>
        ) : (
          <ol className="flex flex-col gap-4">
            {state.groups.map((g, gi) => {
              const last = state.groups.length - 1;
              const label = `group ${gi + 1}${g.title.trim() ? `, ${g.title.trim()}` : ""}`;
              return (
                <li key={g.key} className="flex flex-col gap-3 rounded-md border border-border p-4">
                  <div className="flex flex-wrap items-start gap-2 [&>button]:mt-[22px]">
                    <Field id={ids.group(g.key)} label={`Group ${gi + 1}`} className="min-w-48 flex-1" issue={issue(ids.group(g.key))} required>
                      <Input
                        id={ids.group(g.key)}
                        value={g.title}
                        maxLength={120}
                        placeholder="e.g. Entry"
                        onChange={(e) => update((s) => ({ ...s, groups: s.groups.map((x) => (x.key === g.key ? { ...x, title: e.target.value } : x)) }))}
                        className="h-9"
                      />
                    </Field>
                    <Button
                      id={ids.move(g.key, "up")}
                      variant="outline"
                      size="icon"
                      aria-label={`Move ${label} up`}
                      disabled={gi === 0}
                      onClick={() => update((s) => ({ ...s, groups: move(s.groups, gi, gi - 1) }), moved(g.key, gi - 1, last, "Group", "up"))}
                    >
                      <ArrowUp aria-hidden strokeWidth={1.5} />
                    </Button>
                    <Button
                      id={ids.move(g.key, "down")}
                      variant="outline"
                      size="icon"
                      aria-label={`Move ${label} down`}
                      disabled={gi === last}
                      onClick={() => update((s) => ({ ...s, groups: move(s.groups, gi, gi + 1) }), moved(g.key, gi + 1, last, "Group", "down"))}
                    >
                      <ArrowDown aria-hidden strokeWidth={1.5} />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Remove ${label}`}
                      onClick={() => (g.rules.length || g.title.trim() ? setRemovingGroup(g.key) : removeGroup(g.key))}
                    >
                      <Trash2 aria-hidden strokeWidth={1.5} />
                    </Button>
                  </div>
                  {g.rules.length ? (
                    <ol className="flex flex-col gap-2 pl-4">
                      {g.rules.map((r, ri) => {
                        const rLast = g.rules.length - 1;
                        const setRule = (patch: Partial<RuleState>) =>
                          update((s) => ({ ...s, groups: s.groups.map((x) => (x.key === g.key ? { ...x, rules: x.rules.map((y) => (y.key === r.key ? { ...y, ...patch } : y)) } : x)) }));
                        const setRules = (fn: (rules: readonly RuleState[]) => RuleState[], say: string) =>
                          update((s) => ({ ...s, groups: s.groups.map((x) => (x.key === g.key ? { ...x, rules: fn(x.rules) } : x)) }), say);
                        const rLabel = `rule ${ri + 1}${r.title.trim() ? `, ${r.title.trim()}` : ""}`;
                        return (
                          <li key={r.key} className="flex flex-wrap items-start gap-2 [&>button]:mt-[22px]">
                            <Field id={ids.rule(r.key)} label={`Rule ${ri + 1}`} className="min-w-48 flex-1" issue={issue(ids.rule(r.key))} required>
                              <Input id={ids.rule(r.key)} value={r.title} maxLength={200} onChange={(e) => setRule({ title: e.target.value })} className="h-9" />
                            </Field>
                            <Field id={`${ids.rule(r.key)}-scope`} label="Applies to" className="w-40">
                              <Pick id={`${ids.rule(r.key)}-scope`} value={r.scope} options={SCOPE_OPTIONS} onChange={(scope) => setRule({ scope })} />
                            </Field>
                            <Button
                              id={ids.move(r.key, "up")}
                              variant="outline"
                              size="icon"
                              aria-label={`Move ${rLabel} up`}
                              disabled={ri === 0}
                              onClick={() => setRules((rules) => move(rules, ri, ri - 1), moved(r.key, ri - 1, rLast, "Rule", "up"))}
                            >
                              <ArrowUp aria-hidden strokeWidth={1.5} />
                            </Button>
                            <Button
                              id={ids.move(r.key, "down")}
                              variant="outline"
                              size="icon"
                              aria-label={`Move ${rLabel} down`}
                              disabled={ri === rLast}
                              onClick={() => setRules((rules) => move(rules, ri, ri + 1), moved(r.key, ri + 1, rLast, "Rule", "down"))}
                            >
                              <ArrowDown aria-hidden strokeWidth={1.5} />
                            </Button>
                            <Button variant="outline" size="icon" aria-label={`Remove ${rLabel}`} onClick={() => removeRule(g, ri)}>
                              <Trash2 aria-hidden strokeWidth={1.5} />
                            </Button>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="type-label pl-4 text-muted-foreground">No rules in this group yet.</p>
                  )}
                  <Button
                    id={ids.addRule(g.key)}
                    variant="ghost"
                    className="self-start"
                    onClick={() => {
                      const key = newKey();
                      update((s) => ({ ...s, groups: s.groups.map((x) => (x.key === g.key ? { ...x, rules: [...x.rules, { key, title: "", scope: "always" }] } : x)) }));
                      focusSoon(ids.rule(key));
                    }}
                  >
                    <Plus aria-hidden strokeWidth={1.5} />
                    Add rule{g.title.trim() ? ` to ${g.title.trim()}` : ""}
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <PublishDialog
        open={publishing}
        onOpenChange={setPublishing}
        name={name}
        base={base}
        content={content}
        blocked={issues.length > 0 || problems.length > 0}
        onPublish={actions ? (note) => actions.publish(content, note) : undefined}
      />

      <Dialog open={groupToRemove !== undefined} onOpenChange={(o) => (o ? null : setRemovingGroup(null))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {groupToRemove?.title.trim() ? `“${groupToRemove.title.trim()}”` : "this group"}?</DialogTitle>
            <DialogDescription>
              {groupToRemove?.rules.length
                ? `Its ${groupToRemove.rules.length === 1 ? "rule goes" : `${groupToRemove.rules.length} rules go`} with it. The published version keeps ${groupToRemove.rules.length === 1 ? "it" : "them"} until you publish this draft.`
                : "The published version keeps it until you publish this draft."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Keep group</DialogClose>
            <Button variant="outline" onClick={() => groupToRemove && removeGroup(groupToRemove.key)}>
              <Trash2 aria-hidden strokeWidth={1.5} />
              Remove group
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
