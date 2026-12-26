"use client";

import { oneLine, type LibraryCategory, type LibraryTag, type TagCategoryKind, type TagOp } from "@chartemis/core";
import { AlertTriangle, Archive, ChevronDown, Plus, RotateCcw, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { InlineText, statusText } from "./rules-editor";
import { plural } from "./shared";
import { uid, rulesLinkedTo, TAGS_SCOPE, useModels, useModelsBackend } from "./store";


type TagFields = Partial<Pick<LibraryTag, "value" | "description" | "models" | "noModel">>;
type CategoryFields = Partial<Pick<LibraryCategory, "label" | "pickOne" | "required" | "models" | "noModel">>;

/** Tag edits as ops, so each one saves and can be undone. */
function useTagEdits() {
  const editTags = useModels((s) => s.editTags);
  return {
    tag: (tag: LibraryTag, fields: TagFields, label: string) => editTags({ op: "tag.update", id: tag.id, fields }, label),
    archiveTag: (tag: LibraryTag, archived: boolean) =>
      editTags({ op: archived ? "tag.archive" : "tag.restore", id: tag.id }, `${tag.value} ${archived ? "archived" : "restored"}.`),
    category: (category: LibraryCategory, fields: CategoryFields, label: string) => editTags({ op: "category.update", id: category.id, fields }, label),
    addTag: (category: LibraryCategory, value: string) =>
      editTags({ op: "tag.create", id: uid(), categoryId: category.id, beforeId: null, tag: { value, models: [], noModel: category.noModel } }, `${value} added.`),
    addCategory: (op: Extract<TagOp, { op: "category.create" }>) => editTags(op, `${op.category.label} added.`),
  };
}

const KIND_LABEL: Readonly<Record<TagCategoryKind, string>> = { mistakes: "Mistakes", setups: "Setups", custom: "Custom" };

/** "Applies to": every model, or only some; and whether a trade with no model may carry it. */
function ScopeMenu({
  label,
  scope,
  onChange,
  inherits,
}: {
  label: string;
  scope: { models: readonly string[]; noModel: boolean };
  onChange: (s: { models: string[]; noModel: boolean }) => void;
  /** For a tag: its scope matches the category's, so it reads "Same as category". */
  inherits?: boolean;
}) {
  const allModels = useModels((s) => s.entries);
  const models = allModels.filter((m) => !m.model.archived);
  const names = scope.models.map((id) => models.find((m) => m.model.id === id)?.model.name).filter(Boolean);
  const summary = (scope.models.length === 0 ? "All models" : names.join(", ") || "No active model") + (scope.noModel ? " · no model" : "");
  const toggle = (id: string, on: boolean) => {
    const current = scope.models.length === 0 ? models.map((m) => m.model.id) : [...scope.models];
    const next = on ? [...new Set([...current, id])] : current.filter((x) => x !== id);
    onChange({ models: next.length === models.length ? [] : next, noModel: scope.noModel });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label} applies to: ${inherits ? "same as category" : summary}. Change`}
        className={cn(
          "inline-flex h-8 w-44 items-center justify-between gap-1 rounded-md px-2 type-label outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring",
          inherits ? "text-muted-foreground" : "border border-input",
        )}
      >
        <span className="truncate">{inherits ? "Same as category" : summary}</span> <ChevronDown aria-hidden strokeWidth={1.5} className="size-3 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Applies to trades of</DropdownMenuLabel>
          {models.map((m) => (
            <DropdownMenuCheckboxItem key={m.model.id} checked={scope.models.length === 0 || scope.models.includes(m.model.id)} onCheckedChange={(on) => toggle(m.model.id, on)}>
              {m.model.name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={scope.noModel} onCheckedChange={(noModel) => onChange({ models: [...scope.models], noModel })}>
          Trades with no model
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TagRow({ tag, category, onArchive }: { tag: LibraryTag; category: LibraryCategory; onArchive: (tag: LibraryTag) => void }) {
  const edits = useTagEdits();
  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-2 border-b max-md:gap-y-2 max-md:py-2 md:gap-2 md:grid-cols-[minmax(10rem,14rem)_minmax(12rem,1fr)_11rem_3.5rem_2.5rem] border-border py-1 last:border-b-0", tag.archived && "opacity-60")}>
      <InlineText id={`tag-${tag.id}`} value={tag.value} label={`${category.label} tag name`} onCommit={(value) => edits.tag(tag, { value }, `Renamed to ${value}.`)} className="max-md:col-span-full" />
      <InlineText
        id={`tag-desc-${tag.id}`}
        value={tag.description ?? ""}
        placeholder="Add a description"
        label={`Description of ${tag.value}`}
        onCommit={(description) => edits.tag(tag, { description }, `Description of ${tag.value} saved.`)}
        className="text-muted-foreground max-md:col-span-full"
      />
      <ScopeMenu
        label={tag.value}
        scope={tag}
        inherits={tag.models.length === 0 && tag.noModel === category.noModel}
        onChange={(s) => edits.tag(tag, s, `${tag.value}: models changed.`)}
      />
      <span className="text-right text-[13px] tabular-nums text-muted-foreground max-md:hidden" title="Trades carrying this tag: from your first graded trade">
        —
      </span>
      {tag.archived ? (
        <Button variant="ghost" size="icon" aria-label={`Restore ${tag.value}`} onClick={() => edits.archiveTag(tag, false)}>
          <RotateCcw aria-hidden strokeWidth={1.5} />
        </Button>
      ) : (
        <Button variant="ghost" size="icon" aria-label={`Archive ${tag.value}`} onClick={() => onArchive(tag)}>
          <Archive aria-hidden strokeWidth={1.5} />
        </Button>
      )}
    </li>
  );
}

function CategoryCard({
  category,
  visible,
  onArchiveTag,
}: {
  category: LibraryCategory;
  /** The tags left by the search. */
  visible: readonly LibraryTag[];
  onArchiveTag: (tag: LibraryTag, category: LibraryCategory) => void;
}) {
  const edits = useTagEdits();
  const [newTag, setNewTag] = useState("");
  const [adding, setAdding] = useState(false);
  const titleId = `cat-${category.id}`;
  const active = visible.filter((t) => !t.archived);
  const archived = visible.filter((t) => t.archived);
  const add = () => {
    const value = newTag.trim();
    if (!value) return;
    edits.addTag(category, value);
    setNewTag("");
  };
  return (
    <section aria-labelledby={titleId} className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={titleId} className="sr-only">
          {category.label}
        </h2>
        <InlineText id={`cat-label-${category.id}`} value={category.label} label="Category name" onCommit={(label) => edits.category(category, { label }, `Renamed to ${label}.`)} className="type-card-title h-9 max-w-64" />
        {category.kind !== "custom" ? <span className="rounded-sm border border-input px-1.5 type-label text-muted-foreground">{KIND_LABEL[category.kind]}</span> : null}
        <label className="flex items-center gap-2 pointer-coarse:min-h-11 type-label">
          <Switch aria-label={`Pick one: ${category.label}`} checked={category.pickOne} onCheckedChange={(pickOne) => edits.category(category, { pickOne }, `${category.label}: pick one ${pickOne ? "on" : "off"}.`)} />
          Pick one
        </label>
        <label className="flex items-center gap-2 pointer-coarse:min-h-11 type-label">
          <Switch aria-label={`Required: ${category.label}`} checked={category.required} onCheckedChange={(required) => edits.category(category, { required }, `${category.label}: required ${required ? "on" : "off"}.`)} />
          Required
        </label>
        <ScopeMenu label={category.label} scope={category} onChange={(s) => edits.category(category, s, `${category.label}: models changed.`)} />
        <span className="ml-auto type-label text-muted-foreground">{plural(active.length, "tag")}</span>
      </div>
      {category.description ? <p className="type-label text-muted-foreground">{category.description}</p> : null}
      <ul aria-label={`${category.label} tags`}>
        {[...active, ...archived].map((t) => (
          <TagRow key={t.id} tag={t} category={category} onArchive={(tag) => onArchiveTag(tag, category)} />
        ))}
      </ul>
      {adding ? (
      <div className="flex items-center gap-2">
        <Input
          autoFocus
          onBlur={() => !newTag.trim() && setAdding(false)}
          aria-label={`New ${category.label} tag`}
          placeholder="New tag"
          value={newTag}
          onChange={(e) => setNewTag(oneLine(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          className="max-w-56"
        />
        <Button variant="secondary" size="sm" onClick={add} disabled={!newTag.trim()}>
          Add
        </Button>
      </div>
      ) : (
        <Button variant="ghost" size="sm" className="self-start text-muted-foreground" onClick={() => setAdding(true)}>
          <Plus aria-hidden strokeWidth={1.5} /> Add tag
        </Button>
      )}
    </section>
  );
}

/**
 * One tag library (3R): no versions and no locks. Each category says whether a trade picks one,
 * whether one is required, and which models it applies to. Archiving a Mistakes tag that a rule
 * adds asks first and names the rules (Ikram, 25 Nov).
 */
export function TagLibraryEditor() {
  const library = useModels((s) => s.library);
  const models = useModels((s) => s.entries);
  const saveStatus = useModels((s) => s.status[TAGS_SCOPE] ?? "saved");
  const problemText = useModels((s) => s.problem[TAGS_SCOPE]);
  const retry = useModels((s) => s.retry);
  const undoLast = useModels((s) => s.undoLast);
  const lastChange = useModels((s) => s.undo[TAGS_SCOPE]?.at(-1)?.label);
  const notice = useModels((s) => s.notice[TAGS_SCOPE]);
  const { local } = useModelsBackend();
  const edits = useTagEdits();
  const [pending, setPending] = useState<{ tag: LibraryTag; links: ReturnType<typeof rulesLinkedTo> } | null>(null);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = library
    .filter((c) => !c.archived)
    .map((c) => ({ ...c, tags: q ? c.tags.filter((t) => t.value.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q)) : c.tags }))
    .filter((c) => !q || c.tags.length > 0 || c.label.toLowerCase().includes(q));
  const count = shown.reduce((n, c) => n + c.tags.filter((t) => !t.archived).length, 0);

  const archive = (tag: LibraryTag, category: LibraryCategory) => {
    const links = category.kind === "mistakes" ? rulesLinkedTo(models, tag.id) : [];
    if (links.length) setPending({ tag, links });
    else {
      edits.archiveTag(tag, true);
      setStatus(`${tag.value} archived.`);
    }
  };
  const addCategory = () => {
    const taken = new Set(library.filter((c) => !c.archived).map((c) => c.label.toLowerCase()));
    let label = "New category";
    for (let n = 2; taken.has(label.toLowerCase()); n++) label = `New category ${n}`;
    edits.addCategory({ op: "category.create", id: uid(), beforeId: null, category: { label, pickOne: false, required: false, models: [], noModel: true } });
  };
  const failing = saveStatus === "failed" || saveStatus === "conflict";

  // Ctrl+Z undoes the last tag change, as in the rules editor (a field keeps its own undo).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      e.preventDefault();
      undoLast(TAGS_SCOPE);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undoLast]);

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-14 z-20 -mx-1 flex flex-wrap items-center justify-between gap-3 bg-background/95 px-1 py-2 backdrop-blur md:top-0">
        <div className="flex flex-wrap items-center gap-2">
        <p role="status" aria-live="polite" className="flex items-center gap-2 type-label text-muted-foreground">
          {failing ? <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 text-ochre" /> : null}
          <span className={failing ? "text-foreground" : undefined}>{statusText(saveStatus, problemText)}</span>
          {notice && !failing ? (
            <span className="flex items-center gap-1.5 text-foreground">
              <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 text-ochre" /> {notice}
            </span>
          ) : null}
        </p>
          {saveStatus === "failed" ? (
            <Button variant="secondary" size="sm" onClick={() => retry(TAGS_SCOPE)}>
              <RotateCcw aria-hidden strokeWidth={1.5} /> Retry
            </Button>
          ) : null}
          {saveStatus === "conflict" ? (
            <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
              Show the latest
            </Button>
          ) : null}
        </div>
        <Button variant="secondary" size="sm" disabled={!lastChange} onClick={() => undoLast(TAGS_SCOPE)}>
          <Undo2 aria-hidden strokeWidth={1.5} /> Undo
          {lastChange ? <span className="sr-only">, {lastChange}</span> : null}
        </Button>
      </div>
      <p className="type-body max-w-[70ch] text-muted-foreground">
        Every model and every trade uses these tags. Session and execution window are worked out from the entry time, so they are not tags here.
        {local ? " Lab preview: nothing is saved." : ""}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Input type="search" aria-label="Search tags" placeholder="Search tags" value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-72" />
        <span role="status" className="type-label text-muted-foreground">
          {plural(count, "tag")}
          {q ? ` matching "${query.trim()}"` : ""}
        </span>
      </div>
      {shown.map((c) => (
        <CategoryCard key={c.id} category={library.find((x) => x.id === c.id)!} visible={c.tags} onArchiveTag={archive} />
      ))}
      <Button variant="secondary" className="self-start" onClick={addCategory}>
        <Plus aria-hidden strokeWidth={1.5} /> Add category
      </Button>
      <p aria-live="polite" className="type-label text-muted-foreground">
        {status}
      </p>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive &quot;{pending?.tag.value}&quot;?</DialogTitle>
            <DialogDescription>
              {pending ? `${plural(pending.links.length, "rule")} add${pending.links.length === 1 ? "s" : ""} this tag when missed. Archived, it can't be put on new trades; past trades keep it. Pick another tag for these rules, or restore this one.` : ""}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
            {pending?.links.map((l, i) => (
              <li key={i} className="type-label">
                <span className="font-semibold">{l.model}</span> · {l.group} · {l.rule}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>Keep the tag</DialogClose>
            <Button
              variant="outline"
              onClick={() => {
                if (!pending) return;
                edits.archiveTag(pending.tag, true);
                setStatus(`${pending.tag.value} archived.`);
                setPending(null);
              }}
            >
              <Archive aria-hidden strokeWidth={1.5} /> Archive the tag
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
