"use client";

import { templateProblem } from "@chartemis/core";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { TemplateText } from "@/components/start-my-day/plan-tab";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CreatedResult, NotebookResult } from "@/lib/notebook/actions";
import type { NoteFolder, NoteTemplate } from "@/lib/notebook/data";
import { cn } from "@/lib/utils";

export interface TemplateActions {
  readonly createTemplate: (input: { name: string; kind: "day" | "note"; body: string }) => Promise<CreatedResult>;
  readonly addOffer: (key: string) => Promise<CreatedResult>;
  readonly saveTemplate: (id: string, rev: number, input: { name: string; kind: "day" | "note"; body: string; templateKey: string | null }) => Promise<NotebookResult>;
  readonly deleteTemplate: (id: string, rev: number) => Promise<NotebookResult>;
  readonly saveFolder: (id: string, rev: number, input: { name: string; defaultTemplateId: string | null }) => Promise<NotebookResult>;
}

export interface TemplateOffer {
  readonly key: string;
  readonly name: string;
  readonly kind: "day" | "note";
  readonly body: string;
}

const KIND_LABEL = { day: "Day plan", note: "Note" } as const;

/**
 * Your note templates (4E-i): plain text, yours to edit. Day plan templates fill a day's plan; note
 * templates fill a trade note or one of your own. The London/NY FX ones are offered to add in one
 * click (a copy, then yours). Each folder can have a default, used when a new note opens.
 */
export function TemplatesManager({ templates, offers, folders, actions }: { templates: readonly NoteTemplate[]; offers: readonly TemplateOffer[]; folders: readonly NoteFolder[]; actions: TemplateActions }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (work: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const res = await work();
      if (!res.ok) return setError(res.message ?? null);
      setError(null);
      router.refresh();
    });
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {error ? (
        <p role="alert" className="type-label text-warn">
          {error}
        </p>
      ) : null}
      <section aria-labelledby="your-templates" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="your-templates" className="type-card-title">
            Your templates
          </h2>
          <NewTemplate onCreate={actions.createTemplate} />
        </div>
        {templates.length ? (
          <ul className="flex flex-col gap-3">
            {templates.map((t) => (
              <li key={`${t.id}:${t.rev}`}>
                <TemplateRow template={t} actions={actions} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-body text-muted-foreground">No templates yet. Add one of your own, or start from the London/NY FX ones below.</p>
        )}
      </section>

      {offers.length ? (
        <section aria-labelledby="offers" className="card-surface flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1">
            <h2 id="offers" className="type-card-title">
              London/NY FX templates
            </h2>
            <p className="type-label text-muted-foreground">Adding one copies it into your templates, where you can change it.</p>
          </div>
          <ul className="flex flex-col gap-3">
            {offers.map((o) => (
              <li data-tap-group="chips" key={o.key} className="flex flex-col gap-2 rounded-md bg-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-col">
                    <span className="text-sm font-medium">{o.name}</span>
                    <span className="type-label text-muted-foreground">{KIND_LABEL[o.kind]} template</span>
                  </span>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => actions.addOffer(o.key))}>
                    <Plus aria-hidden strokeWidth={2} /> Add
                  </Button>
                </div>
                <details>
                  <summary className="type-label cursor-pointer rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">Preview</summary>
                  <TemplateText body={o.body} className="mt-2" />
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="defaults" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="defaults" className="type-card-title">
            Folder defaults
          </h2>
          <p className="type-label text-muted-foreground">A new note in a folder opens on its default template. Sessions Recap has none: it is your Close review.</p>
        </div>
        <ul className="flex flex-col">
          {folders
            .filter((f) => f.kind !== "recap")
            .map((f) => {
              const kind = f.kind === "day" ? "day" : "note";
              const options = templates.filter((t) => t.kind === kind);
              const id = `default-${f.id}`;
              return (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0">
                  <label htmlFor={id} className="text-sm">
                    {f.name} <span className="type-label text-muted-foreground">· {KIND_LABEL[kind].toLowerCase()} templates</span>
                  </label>
                  <select
                    id={id}
                    value={f.defaultTemplateId ?? ""}
                    disabled={busy}
                    onChange={(e) => run(() => actions.saveFolder(f.id, f.rev, { name: f.name, defaultTemplateId: e.target.value || null }))}
                    className="h-9 min-w-56 pointer-coarse:h-11 rounded-md border border-[var(--control-border)] bg-surface px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">None</option>
                    {options.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
        </ul>
      </section>
    </div>
  );
}

function NewTemplate({ onCreate }: { onCreate: TemplateActions["createTemplate"] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"day" | "note">("note");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const nameId = useId();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus aria-hidden strokeWidth={2} /> New template
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const problem = templateProblem({ name, body: "" });
              if (problem) return setError(problem);
              start(async () => {
                const res = await onCreate({ name, kind, body: "" });
                if (!res.ok) return setError(res.message);
                setOpen(false);
                setName("");
                setError(null);
                router.refresh();
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>New template</DialogTitle>
              <DialogDescription>Name it and pick what it fills; write its text after.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1">
              <label htmlFor={nameId} className="type-label">
                Name
              </label>
              <Input id={nameId} value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${nameId}-error` : undefined} />
              {error ? (
                <p id={`${nameId}-error`} className="type-label text-warn">
                  {error}
                </p>
              ) : null}
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="type-label mb-1">It fills</legend>
              {(["note", "day"] as const).map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="accent-[var(--color-foreground)]" />
                  {k === "note" ? "Trade notes and your own notes" : "A day's plan (Daily Journal, Today)"}
                </label>
              ))}
            </fieldset>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Add template
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function TemplateRow({ template, actions }: { template: NoteTemplate; actions: TemplateActions }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(template.name);
  const [body, setBody] = useState(template.body);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, start] = useTransition();
  const nameId = useId();
  const bodyId = useId();
  const run = (work: () => Promise<NotebookResult>, done?: () => void) =>
    start(async () => {
      const res = await work();
      if (!res.ok) return setError(res.message);
      setError(null);
      setConfirm(false);
      done?.();
      router.refresh();
    });
  return (
    <div data-tap-group="chips" className={cn("flex flex-col gap-3 rounded-md p-4", editing ? "bg-surface ring-1 ring-[var(--control-border)]" : "bg-raised")}>
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const problem = templateProblem({ name, body });
            if (problem) return setError(problem);
            run(() => actions.saveTemplate(template.id, template.rev, { name, kind: template.kind, body, templateKey: template.templateKey }), () => setEditing(false));
          }}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor={nameId} className="type-label">
              Name
            </label>
            <Input id={nameId} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={bodyId} className="type-label">
              Text <span className="text-muted-foreground">· [brackets] mark what to fill</span>
            </label>
            <Textarea id={bodyId} value={body} rows={14} maxLength={20_000} onChange={(e) => setBody(e.target.value)} className="font-sans" />
          </div>
          {error ? (
            <p role="alert" className="type-label text-warn">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditing(false);
                setName(template.name);
                setBody(template.body);
                setError(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-col">
              <span className="text-sm font-medium">{template.name}</span>
              <span className="type-label text-muted-foreground">
                {KIND_LABEL[template.kind]} template{template.templateKey ? " · from London/NY FX" : ""}
              </span>
            </span>
            <span className="flex gap-1.5">
              <Button size="sm" variant="outline" className="bg-surface" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button size="sm" variant="outline" aria-label={`Delete ${template.name}`} onClick={() => setConfirm(true)}>
                <Trash2 aria-hidden strokeWidth={1.5} />
              </Button>
            </span>
          </div>
          {template.body.trim() ? (
            <details>
              <summary className="type-label cursor-pointer rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">Preview</summary>
              <TemplateText body={template.body} className="mt-2" />
            </details>
          ) : (
            <p className="type-label text-muted-foreground">No text yet.</p>
          )}
          {error ? (
            <p role="alert" className="type-label text-warn">
              {error}
            </p>
          ) : null}
        </>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete “{template.name}”?</DialogTitle>
            <DialogDescription>Notes already written from it keep their text. A folder that has it as its default will have none.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => run(() => actions.deleteTemplate(template.id, template.rev))}>
              <Trash2 aria-hidden strokeWidth={1.5} /> Delete template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
