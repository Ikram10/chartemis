"use client";

import { isNoteEmpty, LINE_BREAK, noteText, templateToDoc, type NoteDoc } from "@chartemis/core";
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RichEditor } from "./rich-editor";

const LINE_BREAKS = new RegExp(LINE_BREAK.source, "g");
import { ownNoteKey, tradeNoteKey, type SendResult } from "./save-coordinator";
import { ConflictPanel, SaveStatusLine } from "./save-status";
import { TemplateDialog, type TemplateChoice } from "./template-dialog";
import { mergeNoteDrafts, type FindTradeNoteAction, type NoteDraft, type SaveNoteAction } from "./use-note-save";
import { useSavedDoc } from "./use-saved-doc";

/**
 * A note's editable part (4E-i), shared by Trade Notes, your own notes and the trade page's Notes
 * tab: an optional title, Use a template, the rich editor and the save status. A trade note with no
 * row yet opens on its folder's default template, saved only once you type (rev 0 creates it).
 *
 * Saves go through the tab's save coordinator (S3 Live): coming back to a note shows the text not yet
 * saved, and a newer version from elsewhere is never put under older local text.
 */
export function NoteEditor({
  id,
  rev,
  folderId,
  tradeId,
  sessionId = null,
  title: initialTitle,
  body,
  templates,
  defaultTemplateId,
  save,
  withTitle,
  label,
  placeholder,
  meta,
  headerActions,
  premium = false,
  findTradeNote,
  restoreNote,
  href,
  docLabel,
}: {
  /** Null: no note yet; the first save gives it an id. */
  id: string | null;
  rev: number;
  folderId: string;
  tradeId: string | null;
  /** A backtest session's note (0027): saved with its session. */
  sessionId?: string | null;
  title: string;
  /** Null: no note yet (a trade note before its first save). */
  body: NoteDoc | null;
  templates: readonly TemplateChoice[];
  defaultTemplateId: string | null;
  save: SaveNoteAction;
  withTitle: boolean;
  label: string;
  placeholder?: string;
  /** Under the title (your own notes): the folder it is in. */
  meta?: string;
  /** Beside the title: favourite and the note's menu. */
  headerActions?: ReactNode;
  /** S3A default-off premium document layout & contextual toolbar. */
  premium?: boolean;
  /** A trade note: what the server holds now, checked before a refused or unanswered first save is sent again. */
  findTradeNote?: FindTradeNoteAction;
  /** Restore a note found in the trash on a first-save conflict. */
  restoreNote?: (id: string, rev: number) => Promise<SendResult>;
  /** Where this note opens, for the notice when it didn't save after you left it. */
  href?: string;
  docLabel?: string;
}) {
  const router = useRouter();
  const key = tradeId ? tradeNoteKey(tradeId) : ownNoteKey(id!);
  const { view, edit, flush, retry, discard, restore } = useSavedDoc<NoteDraft>(
    key,
    { id, rev },
    {
      snapshot: body ? { folderId, title: initialTitle, body } : undefined,
      send: (ack, d) => save(ack.id, ack.rev, { folderId: d.folderId, tradeId, ...(sessionId ? { sessionId } : {}), title: d.title, body: d.body, ...(d.moved ? { moved: true } : {}) }),
      ...(findTradeNote && tradeId
        ? {
            reconcile: async () => {
              const res = await findTradeNote(tradeId);
              if (!res.ok) throw new Error(res.message);
              return res.note;
            },
          }
        : {}),
      merge: mergeNoteDrafts,
      href,
      label: docLabel,
    },
  );
  const defaultTemplate = templates.find((t) => t.id === defaultTemplateId) ?? null;
  // Coming back to a note: the text not yet saved wins over what the page loaded.
  const preferSaved = view.ack.id !== id || view.ack.rev > rev;
  const draft = view.local ?? (preferSaved ? view.saved : null);
  const [initial, setInitial] = useState<NoteDoc>(() => draft?.body ?? body ?? (defaultTemplate ? templateToDoc(defaultTemplate.body) : { type: "doc", content: [{ type: "paragraph" }] }));
  const [version, setVersion] = useState(0);
  const [title, setTitle] = useState(draft?.title ?? initialTitle);
  const current = useRef<NoteDoc>(initial);
  const [empty, setEmpty] = useState(() => isNoteEmpty(initial));
  const [picking, setPicking] = useState(false);
  // A newer version adopted from the server (nothing local outstanding): show it.
  const loaded = useRef({ body, title: initialTitle });
  useEffect(() => {
    loaded.current = preferSaved ? view.saved ?? { body: null, title: "" } : { body, title: initialTitle };
  });
  const seenRemote = useRef(view.remote);
  const showLoaded = () => {
    const doc = loaded.current.body ?? { type: "doc" as const, content: [{ type: "paragraph" }] };
    current.current = doc;
    setInitial(doc);
    setEmpty(isNoteEmpty(doc));
    setTitle(loaded.current.title);
    setVersion((v) => v + 1);
  };
  useEffect(() => {
    if (view.remote === seenRemote.current) return;
    seenRemote.current = view.remote;
    showLoaded();
  }, [view.remote]);
  // A move (a new folderId from the pane) goes out at once, with the text as it stands.
  const lastFolder = useRef(folderId);
  useEffect(() => {
    if (lastFolder.current === folderId) return;
    lastFolder.current = folderId;
    edit({ folderId, title, body: current.current, moved: true });
    flush();
  }, [folderId, title, edit, flush]);

  const change = (next: { title?: string; body?: NoteDoc }) => {
    if (next.body) {
      // Next can preserve this component while recreating the rich editor on return.
      // Its next mount must start with the last edit, even after a refused save.
      setInitial(next.body);
      current.current = next.body;
      setEmpty(isNoteEmpty(next.body));
    }
    edit({ folderId, title: next.title ?? title, body: current.current });
  };

  const existing = view.existing;
  const savedLoaded = view.phase === "conflict" && body !== null && (existing ? id === existing.id && rev >= existing.rev : view.serverRev !== null && rev >= view.serverRev);
  const conflict = (
    <ConflictPanel
      view={view}
      copyText={() => [title.trim(), noteText(current.current)].filter(Boolean).join("\n\n")}
      onUseSaved={savedLoaded ? () => { if (!discard()) router.refresh(); } : null}
      onLoadSaved={!savedLoaded && !existing?.trashed ? () => router.refresh() : null}
      onRestore={
        existing?.trashed && restoreNote
          ? async () => {
              const res = await restore((row) => restoreNote(row.id, row.rev));
              if (res.ok || res.conflict) router.refresh();
            }
          : null
      }
      saved={
        savedLoaded ? (
          <details className="rounded-md border border-hairline bg-surface px-3 py-2">
            <summary className="type-label cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">The saved version</summary>
            <div className="pt-2">
              <RichEditor key={`saved-${rev}`} initial={body!} readOnly premium={premium} label="The saved version (read only)" />
            </div>
          </details>
        ) : null
      }
    />
  );
  const templateButton = (
    <Button
      // On a trade's page the primary is Grade, so the template stays quiet there.
      variant={empty && premium ? "default" : "secondary"}
      size="sm"
      onClick={() => setPicking(true)}
      className={cn(premium && "max-sm:min-h-11 pointer-coarse:min-h-11")}
    >
      <FileText aria-hidden strokeWidth={1.5} /> {empty ? "Use a template" : "Template"}
    </Button>
  );
  const statusNode = <SaveStatusLine view={view} onRetry={retry} />;
  return (
    // Default keeps 80ch wrapper; S3A premium uses full document width while prose caps at 74ch inside RichEditor.
    <div className={cn("flex flex-col gap-3", !premium && "max-w-[80ch]")} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && flush()}>
      {withTitle ? (
        // Your own note's header: the title is the heading (20px, as other notes'), its folder under it.
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor="note-title" className="sr-only">
              Title
            </label>
            <input
              // The note card is labelled by this field (its value is the note's name).
              id="note-title"
              value={title}
              placeholder="Untitled"
              maxLength={200}
              onChange={(e) => {
                const v = e.target.value.replace(LINE_BREAKS, " ");
                setTitle(v);
                change({ title: v });
              }}
              className="type-section-title w-full rounded-sm bg-transparent outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
            {meta ? <p className="type-label text-muted-foreground">{meta}</p> : null}
          </div>
          {headerActions ? <div className="flex items-center gap-1.5 max-sm:gap-3 sm:pointer-coarse:gap-4">{headerActions}</div> : null}
        </header>
      ) : null}
      {premium ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {templateButton}
          {statusNode}
        </div>
      )}
      {conflict}
      <RichEditor
        key={version}
        initial={initial}
        label={label}
        placeholder={placeholder}
        premium={premium}
        utilityLeft={premium ? templateButton : undefined}
        utilityRight={premium ? statusNode : undefined}
        hasSaveError={premium && (view.phase === "retry" || view.phase === "refused" || view.phase === "conflict")}
        onChange={(doc) => change({ body: doc })}
      />
      <TemplateDialog
        open={picking}
        onOpenChange={setPicking}
        templates={templates}
        defaultId={defaultTemplateId}
        replaces={!empty}
        onUse={(t) => {
          const doc = templateToDoc(t.body);
          setInitial(doc);
          setVersion((v) => v + 1);
          change({ body: doc });
        }}
      />
    </div>
  );
}
