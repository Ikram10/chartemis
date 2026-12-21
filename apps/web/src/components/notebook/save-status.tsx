"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DocView } from "./save-coordinator";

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
            Try again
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
  onKeepMine,
  onLoadSaved,
  onRestore,
  saved,
  noun = "note",
}: {
  view: DocView<unknown>;
  copyText: () => string;
  /** Take the saved version (the local text is dropped). */
  onUseSaved: () => void;
  /** Save the local text over the saved version, deliberately. Null: the saved version isn't loaded yet. */
  onKeepMine: (() => void) | null;
  /** Load the saved version to compare (a reload). */
  onLoadSaved: (() => void) | null;
  /** The note already there is in the trash: restore it first. */
  onRestore: (() => void) | null;
  /** The saved version, read only, once loaded. */
  saved?: ReactNode;
  noun?: string;
}) {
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
        {onKeepMine ? (
          <Button size="sm" variant="outline" className="bg-surface max-sm:min-h-11 pointer-coarse:min-h-11" onClick={onKeepMine}>
            Keep mine
          </Button>
        ) : null}
        {onLoadSaved ? (
          <Button size="sm" variant="outline" className="bg-surface max-sm:min-h-11 pointer-coarse:min-h-11" onClick={onLoadSaved}>
            Show the saved version
          </Button>
        ) : null}
        <Button size="sm" variant="outline" className="bg-surface max-sm:min-h-11 pointer-coarse:min-h-11" onClick={onUseSaved}>
          Use the saved version
        </Button>
      </div>
      {copied ? (
        <p role="status" className="type-label text-muted-foreground">
          {copied === "yes" ? "Copied. Paste it anywhere to keep it." : "Couldn't copy: select the text in the editor and copy it."}
        </p>
      ) : null}
      <p className="type-label text-muted-foreground">Keep mine replaces the saved version with your text. Use the saved version drops your text from this tab.</p>
      {saved}
    </section>
  );
}
