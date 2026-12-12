"use client";

/**
 * Where a trade's stop came from (0037; Codex trader review W1, Ikram 12 Dec 2026). A stop read
 * from a closing row of an import is only the stop at that close, so it reads "Unconfirmed" until
 * the trader confirms it, or corrects it to the stop the trade opened with. Confirming changes no
 * figure; a correction re-works risk and R and leaves a saved grade as it was (non-negotiable 3).
 */
import { useId, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { InfoTip } from "@/components/info-tip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StopResult } from "@/lib/trades/stop-actions";
import type { StopSource } from "@/lib/trades/trade-page";

export type StopActions = {
  readonly confirm: (id: string, rev: number) => Promise<StopResult>;
  readonly correct: (id: string, rev: number, stop: string) => Promise<StopResult>;
};

export const STOP_SOURCE_WORDS: Record<StopSource, string> = {
  typed: "Confirmed by you",
  broker: "From the broker",
  inferred: "Unconfirmed · from a closing row",
};

export function StopSourceLine({
  id,
  rev,
  source: storedSource,
  actions,
  graded,
  onSaved,
  onReload,
}: {
  id: string;
  rev: number;
  source: StopSource;
  /** None in read-only places (an archived account, a sample). */
  actions?: StopActions;
  graded: boolean;
  onSaved: (rev?: number) => void;
  onReload: () => void;
}) {
  // Saved here: reads as confirmed at once, before the page reads the trade again.
  const [savedHere, setSavedHere] = useState(false);
  const source: StopSource = savedHere ? "typed" : storedSource;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; conflict?: boolean } | null>(null);
  const inputId = useId();
  const problemId = useId();
  const correctRef = useRef<HTMLButtonElement>(null);

  if (source !== "inferred") {
    return (
      <span role="status" className="type-label block text-muted-foreground">
        {STOP_SOURCE_WORDS[source]}
      </span>
    );
  }

  const run = async (call: () => Promise<StopResult>) => {
    setBusy(true);
    setProblem(null);
    const res = await call();
    setBusy(false);
    if (!res.ok) {
      setProblem({ message: res.message, conflict: res.conflict });
      return;
    }
    setEditing(false);
    setSavedHere(true);
    onSaved(res.rev);
  };

  return (
    <span className="flex flex-col gap-2">
      <span className="type-label flex items-center gap-1.5 text-warn">
        <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
        <span>{STOP_SOURCE_WORDS.inferred}</span>
        <InfoTip
          label="Why this stop is unconfirmed"
          text="The import read this stop from a closing row, so it is the stop when the trade closed. If you moved it during the trade, its risk and R are off. Confirm it, or correct it to the stop you opened with."
        />
      </span>
      {actions ? (
        editing ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => actions.correct(id, rev, value));
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setEditing(false);
                setProblem(null);
                requestAnimationFrame(() => correctRef.current?.focus());
              }
            }}
          >
            <label htmlFor={inputId} className="sr-only">
              The stop you opened with
            </label>
            <Input
              id={inputId}
              autoFocus
              inputMode="decimal"
              className="h-8 w-32 font-mono"
              placeholder="Initial stop"
              value={value}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? problemId : undefined}
              onChange={(e) => setValue(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={busy || !value.trim()}>
              Save stop
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setProblem(null); }}>
              Cancel
            </Button>
            {graded ? <span className="type-label w-full text-muted-foreground">The saved grade stays as it was graded.</span> : null}
          </form>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void run(() => actions.confirm(id, rev))}>
              Confirm stop
            </Button>
            <Button ref={correctRef} type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(true)}>
              Correct
            </Button>
          </span>
        )
      ) : null}
      {problem ? (
        <span id={problemId} role="alert" className="type-label flex flex-wrap items-center gap-2 text-warn">
          {problem.message}
          {problem.conflict ? (
            <Button type="button" size="sm" variant="outline" onClick={onReload}>
              Reload
            </Button>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
