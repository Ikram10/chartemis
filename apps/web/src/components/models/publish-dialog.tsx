"use client";

import { diffForDocs, versionDiff, versionTitle, type StrategyContent } from "@chartemis/core";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CopyForDocs, VersionDiff } from "./version-diff";

export type PublishResult = { readonly ok: true; readonly number: number } | { readonly ok: false; readonly message: string };

const NOTE_MAX = 1000;

/**
 * Publish a model draft (Q98): the diff against the version it came from, "Copy for the docs" (the
 * Markdown block for docs/trading and the claude.ai Trading project), and a required change note.
 * Publish stays off while nothing has changed or a problem is open. The lab passes no `onPublish`.
 */
export function PublishDialog({
  open,
  onOpenChange,
  name,
  base,
  content,
  blocked,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  base: { readonly number: number; readonly label: string; readonly content: StrategyContent };
  content: StrategyContent;
  blocked: boolean;
  onPublish?: (note: string) => Promise<PublishResult>;
}) {
  const uid = useId();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const lines = versionDiff(base.content, content);
  const next = base.number + 1;
  const markdown = diffForDocs(versionTitle(content, base.number, next), lines);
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
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Publish {name} version {next}
          </DialogTitle>
          <DialogDescription>
            Changes against {base.label}. Once published, version {next} is locked; version {base.number} and the reviews graded on it stay as they are.
          </DialogDescription>
        </DialogHeader>
        <section aria-labelledby={`${uid}-changes`} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id={`${uid}-changes`} className="type-label text-muted-foreground">
              {lines.length === 0 ? "No changes" : `${lines.length} ${lines.length === 1 ? "change" : "changes"}`}
            </h3>
            <CopyForDocs markdown={markdown} disabled={lines.length === 0} />
          </div>
          <VersionDiff lines={lines} empty="Nothing has changed since the published version, so there is nothing to publish." />
          {lines.length ? (
            <details className="type-label text-muted-foreground">
              <summary className="cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">Show the Markdown for the docs</summary>
              <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-raised p-3 font-mono text-xs whitespace-pre-wrap text-foreground">{markdown}</pre>
            </details>
          ) : null}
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
          <textarea
            id={`${uid}-note`}
            value={note}
            maxLength={NOTE_MAX}
            aria-required
            aria-describedby={`${uid}-note-hint`}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What changed and why, e.g. Star II reworded after the 24 Nov review."
            rows={3}
            className="type-body w-full resize-y rounded-md border border-input bg-transparent px-2.5 py-2 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          <span id={`${uid}-note-hint`} className="type-label text-muted-foreground">
            Shown on the Versions tab. {note.length} of {NOTE_MAX}.
          </span>
        </div>
        <p role="status" className="type-label min-h-4 text-muted-foreground">
          {status || reason}
        </p>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Keep editing</DialogClose>
          <Button
            disabled={!canPublish}
            onClick={async () => {
              if (!onPublish) {
                setStatus(`Lab preview: nothing is published. In the app this becomes version ${next}.`);
                return;
              }
              setBusy(true);
              const result = await onPublish(note.trim());
              setBusy(false);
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
