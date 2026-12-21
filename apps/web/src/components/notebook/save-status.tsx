"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DELETED, type DocView } from "./save-coordinator";

const LINE = "type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11";

/** A save's state in one line: Unsaved changes, Saving…, Saved, or what went wrong with Try again. */
export function SaveStatusLine({ view, onRetry, className }: { view: DocView<unknown>; onRetry: () => void; className?: string }) {
  const text =
    view.phase === "pending"
      ? "Unsaved changes"
      : view.phase === "saving"
        ? "Saving…"
        : view.phase === "saved"
          ? "Saved"
          : view.phase === "retry" || view.phase === "refused"
            ? (view.message ?? "")
            : view.phase === "conflict"
              ? "Not saved: this note changed elsewhere"
              : "";
  const warn = view.phase === "retry" || view.phase === "refused" || view.phase === "conflict";
  return (
    <p role="status" aria-live="polite" className={cn("type-label", warn ? "text-warn" : "text-muted-foreground", className)}>
      {text}
      {view.phase === "retry" ? (
        <>
          {" "}
          <button type="button" onClick={onRetry} className={LINE}>
            {view.message === DELETED ? "Save as a new note" : "Try again"}
          </button>
        </>
      ) : null}
    </p>
  );
}

/**
 * A conflict: the trader's text stays in the editor, nothing is overwritten, and the choice is
 * theirs. Copy keeps a copy whatever they pick; the saved version can be read before choosing.
 */
export function ConflictPanel({
  view,
  copyText,
  onUseSaved,
  onLoadSaved,
  onRestore,
  saved,
  noun = "note",
}: {
  view: DocView<unknown>;
  copyText: () => string;
  /** Take the saved version (the local text is dropped). */
  onUseSaved: (() => void) | null;
  /** Load the saved version to compare (a reload). */
  onLoadSaved: (() => void) | null;
  /** The note already there is in the trash: restore it first. */
  onRestore: (() => void) | null;
  /** The saved version, read only, once loaded. */
  saved?: ReactNode;
  noun?: string;
}) {
  const [loading, startLoading] = useTransition();
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  if (view.phase !== "conflict") return null;
  return (
    <section aria-label="Choose a version" className="flex flex-col gap-3 rounded-[12px] border border-hairline bg-raised px-4 py-3">
      <p className="type-body text-warn">{view.message}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="bg-surface max-sm:min-h-11 pointer-coarse:min-h-11"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(copyText());
              setCopied("yes");
            } catch {
              setCopied("no");
            }
          }}
        >
          Copy my text
        </Button>
        {onRestore ? (
          <Button size="sm" variant="outline" className="bg-surface max-sm:min-h-11 pointer-coarse:min-h-11" onClick={onRestore}>
            Restore the saved {noun}
          </Button>
        ) : null}
        {onLoadSaved ? (
          <Button size="sm" variant="outline" className="bg-surface max-sm:min-h-11 pointer-coarse:min-h-11" disabled={loading} onClick={() => startLoading(onLoadSaved)}>
            {loading ? "Loading saved version…" : "Show the saved version"}
          </Button>
        ) : null}
        <Button size="sm" variant="outline" className="bg-surface max-sm:min-h-11 pointer-coarse:min-h-11" disabled={!onUseSaved || loading} onClick={onUseSaved ?? undefined}>
          Use the saved version
        </Button>
      </div>
      {copied ? (
        <p role="status" className="type-label text-muted-foreground">
          {copied === "yes" ? "Copied. Paste it anywhere to keep it." : "Couldn't copy: select the text in the editor and copy it."}
        </p>
      ) : null}
      <p className="type-label text-muted-foreground">Choosing the saved version discards your text from this tab.</p>
      {saved}
    </section>
  );
}
