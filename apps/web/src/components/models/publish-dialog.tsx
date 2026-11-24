"use client";

import { diffForDocs, versionDiff, versionTitle, type DiffLine, type StrategyContent } from "@chartemis/core";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { CopyForDocs, VersionDiff } from "./version-diff";

export type PublishResult = { readonly ok: true; readonly number: number } | { readonly ok: false; readonly message: string };

const NOTE_MAX = 1000;

/** The Markdown for the docs, behind a disclosure (also the fallback when copying fails). */
export function MarkdownPreview({ markdown }: { markdown: string }) {
  return (
    <details className="type-label text-muted-foreground">
      <summary className="cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">Show the Markdown</summary>
      <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-(--control-border) p-3 font-mono text-xs whitespace-pre-wrap text-foreground">{markdown}</pre>
    </details>
  );
}

/**
 * Publish a model draft (Q98): the diff against the version it came from, "Copy for the docs" (the
 * Markdown block for docs/trading and the claude.ai Trading project), and a required change note.
 * The lab passes no `onPublish`.
 */
export function PublishDialog({
  name,
  base,
  content,
  ...rest
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  base: { readonly number: number; readonly label: string; readonly content: StrategyContent };
  content: StrategyContent;
  blocked: boolean;
  onPublish?: (note: string) => Promise<PublishResult>;
}) {
  const lines = versionDiff(base.content, content);
  const next = base.number + 1;
  return (
    <PublishDialogFrame
      {...rest}
      title={`Publish ${name} version ${next}`}
      description={`Changes against ${base.label}. Once published, version ${next} is locked; version ${base.number} and the reviews graded on it stay as they are.`}
      next={next}
      lines={lines}
      markdown={diffForDocs(versionTitle(content, base.number, next), lines)}
      notePlaceholder="What changed and why, e.g. Star II reworded after the 24 Nov review."
    />
  );
}

/**
 * The publish dialog for any versioned draft (Q98): the diff, "Copy for the docs", and a required
 * change note. Only the diff scrolls, so the note and Publish stay in view. Publish stays off while
 * nothing has changed or a problem is open.
 */
export function PublishDialogFrame({
  open,
  onOpenChange,
  title,
  description,
  next,
  lines,
  markdown,
  notePlaceholder,
  blocked,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** The number the version gets. */
  next: number;
  lines: readonly DiffLine[];
  markdown: string;
  notePlaceholder: string;
  blocked: boolean;
  onPublish?: (note: string) => Promise<PublishResult>;
}) {
  const uid = useId();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const noteMissing = !note.trim();
  const canPublish = lines.length > 0 && !blocked && !noteMissing && !busy;
  const reason = lines.length === 0 ? "Nothing has changed since the published version." : blocked ? "Fix the problems in the draft first." : noteMissing ? "Add a change note to publish." : "";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setStatus("");
      }}
    >
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-3xl" initialFocus={lines.length ? noteRef : undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <section aria-labelledby={`${uid}-changes`} className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id={`${uid}-changes`} className="type-label text-muted-foreground">
              {lines.length === 0 ? "No changes" : `${lines.length} ${lines.length === 1 ? "change" : "changes"}`}
            </h3>
            <CopyForDocs markdown={markdown} disabled={lines.length === 0} />
          </div>
          <div tabIndex={lines.length ? 0 : undefined} aria-label={lines.length ? "Changes, scrollable" : undefined} className="min-h-0 overflow-y-auto rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-h-[40vh]">
            <VersionDiff lines={lines} empty="Nothing has changed since the published version, so there is nothing to publish." />
          </div>
          {lines.length ? <MarkdownPreview markdown={markdown} /> : null}
        </section>
        <div className="flex flex-col gap-1.5">
          <span className="flex items-baseline gap-0.5">
            <label htmlFor={`${uid}-note`} className="type-label text-muted-foreground">
              Change note
            </label>
            <span aria-hidden className="type-label text-muted-foreground">
              *
            </span>
          </span>
          <Textarea
            ref={noteRef}
            id={`${uid}-note`}
            value={note}
            maxLength={NOTE_MAX}
            aria-required
            aria-describedby={`${uid}-note-hint`}
            onChange={(e) => setNote(e.target.value)}
            placeholder={notePlaceholder}
            rows={3}
          />
          <span id={`${uid}-note-hint`} className="type-label text-muted-foreground">
            Shown on the Versions tab · {note.length} of {NOTE_MAX}
          </span>
        </div>
        <DialogFooter className="items-center">
          <p id={`${uid}-reason`} role="status" className="type-label mr-auto text-muted-foreground">
            {status || reason}
          </p>
          <DialogClose render={<Button variant="outline" />}>Keep editing</DialogClose>
          <Button
            disabled={!canPublish}
            aria-describedby={`${uid}-reason`}
            onClick={async () => {
              if (!onPublish) {
                setStatus(`Lab preview: nothing is published. In the app this becomes version ${next}.`);
                return;
              }
              setBusy(true);
              const result = await onPublish(note.trim());
              // On success the dialog stays locked (no second publish) while the page moves to the new version.
              if (!result.ok) setBusy(false);
              setStatus(result.ok ? `Published as version ${result.number}.` : result.message);
            }}
          >
            Publish version {next}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
