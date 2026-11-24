"use client";

import type { DiffLine } from "@chartemis/core";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const KIND: Readonly<Record<DiffLine["kind"], { label: string; sign: string }>> = {
  added: { label: "Added", sign: "+" },
  removed: { label: "Removed", sign: "−" },
  changed: { label: "Changed", sign: "~" },
};

/**
 * What changed between two versions (Q98), one row per line: a neutral kind label with its sign
 * (never colour alone), the item, then before and after. Used by the publish dialog and a version's page.
 */
export function VersionDiff({ lines, empty = "No changes yet." }: { lines: readonly DiffLine[]; empty?: string }) {
  if (lines.length === 0) return <p className="type-body text-muted-foreground">{empty}</p>;
  return (
    <ul aria-label="Changes" className="flex flex-col">
      {lines.map((l, i) => (
        <li key={`${l.kind}-${l.item}-${i}`} className="flex flex-col gap-1.5 border-t border-border py-3 first:border-t-0 first:pt-0">
          <p className="type-body flex flex-wrap items-baseline gap-2">
            <span className="type-label rounded-sm bg-raised px-1.5 py-0.5 text-muted-foreground">
              <span aria-hidden className="font-mono">
                {KIND[l.kind].sign}
              </span>{" "}
              {KIND[l.kind].label}
            </span>
            <span className="font-medium">{l.item}</span>
          </p>
          {l.before !== undefined || l.after !== undefined ? (
            <dl className={cn("grid gap-x-4 gap-y-1", l.before !== undefined && l.after !== undefined && "md:grid-cols-2")}>
              {l.before !== undefined ? (
                <div className="flex flex-col gap-0.5">
                  <dt className="type-label text-muted-foreground">Before</dt>
                  <dd className="type-body whitespace-pre-wrap text-muted-foreground">{l.before}</dd>
                </div>
              ) : null}
              {l.after !== undefined ? (
                <div className="flex flex-col gap-0.5">
                  <dt className="type-label text-muted-foreground">After</dt>
                  <dd className="type-body whitespace-pre-wrap">{l.after}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Copies the Markdown block from `diffForDocs`, for docs/trading and the claude.ai Trading project. */
export function CopyForDocs({ markdown, disabled }: { markdown: string; disabled?: boolean }) {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(markdown);
            setCopied("done");
          } catch {
            setCopied("failed");
          }
        }}
      >
        {copied === "done" ? <Check aria-hidden strokeWidth={1.5} /> : <Copy aria-hidden strokeWidth={1.5} />}
        Copy for the docs
      </Button>
      <span role="status" className="type-label text-muted-foreground">
        {copied === "done" ? "Copied as Markdown." : copied === "failed" ? "Couldn't copy. Select the text below instead." : ""}
      </span>
    </span>
  );
}
