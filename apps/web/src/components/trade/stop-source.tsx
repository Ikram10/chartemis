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
import { formatR } from "@/lib/format";
import { parsePrice } from "@/lib/grading/engine";
import { correctionPreview, type CorrectionPreview, type MovedStopRow } from "@/lib/trades/moved-stop-rows";
import type { StopResult } from "@/lib/trades/stop-actions";
import type { StopSource } from "@/lib/trades/trade-page";

export type StopActions = {
  readonly confirm: (id: string, rev: number) => Promise<StopResult>;
  readonly correct: (id: string, rev: number, stop: string) => Promise<StopResult>;
};

/** What computeR needs to show a corrected stop's new R before it is saved (premium plan D4). */
export type StopPreviewInput = Pick<MovedStopRow, "direction" | "entry" | "preview"> & { readonly r: number | null };

/** The new R, or why there is none, and what a save recalculates: short lines under the stop field. */
export function StopPreviewText({ id, r, preview: p, graded }: { id: string; r: number | null; preview: CorrectionPreview | null; graded: boolean }) {
  return (
    <span id={id} aria-live="polite" className="type-label flex w-full flex-col gap-0.5 text-muted-foreground">
      {!p ? (
        <span>Type the stop to see the trade&apos;s R before you save.</span>
      ) : p.ok ? (
        <>
          <span>
            R {r !== null ? formatR(r) : "none"} → <span className="text-foreground">{formatR(p.r)}</span> · net unchanged. The Dashboard, Reports and expectancy use the new R.
          </span>
          {graded ? <span>Its grade, and the model, rule, mistake and rules-vs-results figures from it, keep the graded R until you grade again.</span> : null}
        </>
      ) : (
        <span>
          {p.reason === "wrong-side"
            ? "The stop must be on the loss side of the entry."
            : p.reason === "no-pip-value"
              ? "This instrument has no pip value in your account's currency, so its R can't be worked out."
              : "Type the stop as a price."}
        </span>
      )}
    </span>
  );
}

/** The trade page's version: works out the preview from the typed text. */
export function StopPreviewLine({ id, input, value, graded }: { id: string; input: StopPreviewInput | undefined; value: string; graded: boolean }) {
  if (!input) return graded ? <span id={id} className="type-label w-full text-muted-foreground">The saved grade stays as it was graded.</span> : null;
  return <StopPreviewText id={id} r={input.r} preview={value.trim() ? correctionPreview(input, parsePrice(value)) : null} graded={graded} />;
}

/** Save stays off until a preview can work out the new R (or, with no preview, until something is typed). */
export const canSaveStop = (input: StopPreviewInput | undefined, value: string): boolean =>
  input ? correctionPreview(input, parsePrice(value)).ok : Boolean(value.trim());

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
  preview,
  onSaved,
  onReload,
}: {
  id: string;
  rev: number;
  source: StopSource;
  /** Shows the corrected stop's new R before saving (premium plan D4). */
  preview?: StopPreviewInput;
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
  const previewId = useId();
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
              aria-describedby={[problem ? problemId : null, previewId].filter(Boolean).join(" ")}
              onChange={(e) => setValue(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={busy || !canSaveStop(preview, value)}>
              Save stop
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setProblem(null); }}>
              Cancel
            </Button>
            <StopPreviewLine id={previewId} input={preview} value={value} graded={graded} />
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

/**
 * An imported trade with no usable stop: set the stop it opened with (premium plan G2), through the
 * same correction as an unconfirmed stop (0037's set_trade_stop needs no earlier stop). The trade
 * gains an R; a saved grade stays as graded until you grade again.
 */
export function SetInitialStop({
  id,
  rev,
  actions,
  graded,
  preview,
  onSaved,
  onReload,
}: {
  id: string;
  rev: number;
  actions: StopActions;
  graded: boolean;
  preview?: StopPreviewInput;
  onSaved: (rev?: number) => void;
  onReload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; conflict?: boolean } | null>(null);
  const inputId = useId();
  const previewId = useId();
  const openRef = useRef<HTMLButtonElement>(null);
  if (!editing) {
    return (
      <Button ref={openRef} type="button" size="sm" variant="outline" className="w-fit" onClick={() => setEditing(true)}>
        Set initial stop
      </Button>
    );
  }
  return (
    <span className="flex flex-col gap-2">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setProblem(null);
          const res = await actions.correct(id, rev, value);
          setBusy(false);
          if (!res.ok) return setProblem({ message: res.message, conflict: res.conflict });
          setEditing(false);
          onSaved(res.rev);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setEditing(false);
            setProblem(null);
            requestAnimationFrame(() => openRef.current?.focus());
          }
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          The stop you opened with
        </label>
        <Input id={inputId} autoFocus inputMode="decimal" className="h-8 w-32 font-mono" placeholder="Initial stop" value={value} aria-describedby={previewId} onChange={(e) => setValue(e.target.value)} />
        <Button type="submit" size="sm" disabled={busy || !canSaveStop(preview, value)}>
          Save stop
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        <StopPreviewLine id={previewId} input={preview} value={value} graded={graded} />
      </form>
      {problem ? (
        <span role="alert" className="type-label flex flex-wrap items-center gap-2 text-warn">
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
