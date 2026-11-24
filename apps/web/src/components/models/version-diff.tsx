"use client";

import type { DiffLine } from "@chartemis/core";
import { Check, Copy } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const KIND: Readonly<Record<DiffLine["kind"], { label: string; sign: string }>> = {
  added: { label: "Added", sign: "+" },
  removed: { label: "Removed", sign: "−" },
  changed: { label: "Changed", sign: "~" },
};

type Part = { readonly text: string; readonly same: boolean };

/** Word-level difference (longest common subsequence over words and spaces), for one side each. */
export function wordDiff(before: string, after: string): { before: Part[]; after: Part[] } {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  const left: Part[] = [];
  const right: Part[] = [];
  const push = (list: Part[], text: string, same: boolean) => {
    const prev = list[list.length - 1];
    if (prev && prev.same === same) list[list.length - 1] = { text: prev.text + text, same };
    else list.push({ text, same });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push(left, a[i]!, true);
      push(right, b[j]!, true);
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) push(left, a[i++]!, false);
    else push(right, b[j++]!, false);
  }
  while (i < a.length) push(left, a[i++]!, false);
  while (j < b.length) push(right, b[j++]!, false);
  return { before: left, after: right };
}

/** Struck through or underlined on a tint: not colour alone (design-direction §5.1). */
function Marked({ parts, kind }: { parts: readonly Part[]; kind: "del" | "ins" }) {
  return (
    <>
      {parts.map((p, i) =>
        p.same || !p.text.trim() ? (
          <Fragment key={i}>{p.text}</Fragment>
        ) : kind === "del" ? (
          <del key={i} className="rounded-sm bg-[color-mix(in_srgb,var(--color-muted-foreground)_18%,transparent)] px-0.5 line-through decoration-1">
            {p.text}
          </del>
        ) : (
          <ins key={i} className="rounded-sm bg-[color-mix(in_srgb,var(--color-muted-foreground)_18%,transparent)] px-0.5 underline decoration-1 underline-offset-2">
            {p.text}
          </ins>
        ),
      )}
    </>
  );
}

/**
 * What changed between two versions (Q98), one row per line: a neutral kind label with its sign
 * (never colour alone), the item, then before and after with the changed words marked. Used by the
 * publish dialog and a version's page.
 */
export function VersionDiff({ lines, empty = "No changes yet." }: { lines: readonly DiffLine[]; empty?: string }) {
  if (lines.length === 0) return <p className="type-body text-muted-foreground">{empty}</p>;
  return (
    <ul aria-label="Changes" className="flex flex-col">
      {lines.map((l, i) => {
        const words = l.before !== undefined && l.after !== undefined ? wordDiff(l.before, l.after) : null;
        return (
          <li key={`${l.kind}-${l.item}-${i}`} className="flex flex-col gap-1.5 border-t border-border py-3 first:border-t-0 first:pt-0">
            <p className="type-body flex flex-wrap items-baseline gap-2">
              <span className="type-label rounded-sm border border-(--control-border) px-1.5 py-0.5 text-muted-foreground">
                <span aria-hidden className="font-mono">
                  {KIND[l.kind].sign}
                </span>{" "}
                {KIND[l.kind].label}
              </span>
              <span className="font-medium">{l.item}</span>
            </p>
            {l.before !== undefined || l.after !== undefined ? (
              <dl className={cn("grid gap-x-4 gap-y-1", words && "md:grid-cols-2")}>
                {l.before !== undefined ? (
                  <div className="flex flex-col gap-0.5">
                    <dt className="type-label text-muted-foreground">Before</dt>
                    <dd className="type-body whitespace-pre-wrap text-muted-foreground">{words ? <Marked parts={words.before} kind="del" /> : l.before}</dd>
                  </div>
                ) : null}
                {l.after !== undefined ? (
                  <div className="flex flex-col gap-0.5">
                    <dt className="type-label text-muted-foreground">After</dt>
                    <dd className="type-body whitespace-pre-wrap">{words ? <Marked parts={words.after} kind="ins" /> : l.after}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </li>
        );
      })}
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
        {copied === "done" ? "Copied as Markdown." : copied === "failed" ? "Couldn't copy. Open “Show the Markdown” and select it instead." : ""}
      </span>
    </span>
  );
}
