"use client";

import { isNoteEmpty, LINE_BREAK, templateToDoc, type NoteDoc } from "@chartemis/core";
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RichEditor } from "./rich-editor";

const LINE_BREAKS = new RegExp(LINE_BREAK.source, "g");
import { TemplateDialog, type TemplateChoice } from "./template-dialog";
import { saveStatusText, useNoteSave, type SaveNoteAction } from "./use-note-save";

/**
 * A note's editable part (4E-i), shared by Trade Notes, your own notes and the trade page's Notes
 * tab: an optional title, Use a template, the rich editor and the save status. A trade note with no
 * row yet opens on its folder's default template, saved only once you type (rev 0 creates it).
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
  revRef,
  meta,
  headerActions,
  premium = false,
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
  /** Shared with the note's menu, so its buttons use the rev the last save returned. */
  revRef?: MutableRefObject<number>;
  /** Under the title (your own notes): the folder it is in. */
  meta?: string;
  /** Beside the title: favourite and the note's menu. */
  headerActions?: ReactNode;
  /** S3A default-off premium document layout & contextual toolbar. */
  premium?: boolean;
}) {
  const router = useRouter();
  const defaultTemplate = templates.find((t) => t.id === defaultTemplateId) ?? null;
  const [initial, setInitial] = useState<NoteDoc>(() => body ?? (defaultTemplate ? templateToDoc(defaultTemplate.body) : { type: "doc", content: [{ type: "paragraph" }] }));
  const [version, setVersion] = useState(0);
  const [title, setTitle] = useState(initialTitle);
  const current = useRef<NoteDoc>(initial);
  const [empty, setEmpty] = useState(() => isNoteEmpty(initial));
  const [picking, setPicking] = useState(false);
  const { status, schedule, flush } = useNoteSave({ id, rev, tradeId, sessionId, save, revRef });
  // A move (a new folderId from the pane) goes out at once, with the text as it stands.
  const lastFolder = useRef(folderId);
  useEffect(() => {
    if (lastFolder.current === folderId) return;
    lastFolder.current = folderId;
    schedule({ folderId, title, body: current.current, moved: true });
    flush();
  }, [folderId, title, schedule, flush]);

  const change = (next: { title?: string; body?: NoteDoc }) => {
    if (next.body) {
      current.current = next.body;
      setEmpty(isNoteEmpty(next.body));
    }
    schedule({ folderId, title: next.title ?? title, body: current.current });
  };

  const text = saveStatusText(status);
  const templateButton = (
    <Button
      variant={empty ? "default" : "secondary"}
      size="sm"
      onClick={() => setPicking(true)}
      className={cn(premium && "max-sm:min-h-11 pointer-coarse:min-h-11")}
    >
      <FileText aria-hidden strokeWidth={1.5} /> {empty ? "Use a template" : "Template"}
    </Button>
  );
  const statusNode = (
    <p role="status" aria-live="polite" className={cn("type-label", status.kind === "error" ? "text-warn" : "text-muted-foreground")}>
      {text}
      {status.kind === "error" && status.stopped ? (
        <>
          {" "}
          <button type="button" onClick={() => router.refresh()} className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Reload
          </button>
        </>
      ) : null}
    </p>
  );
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
      <RichEditor
        key={version}
        initial={initial}
        label={label}
        placeholder={placeholder}
        premium={premium}
        utilityLeft={premium ? templateButton : undefined}
        utilityRight={premium ? statusNode : undefined}
        hasSaveError={premium && status.kind === "error"}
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
