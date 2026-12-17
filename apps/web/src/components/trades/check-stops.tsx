"use client";

/**
 * Check stops (premium plan D4, Ikram 17 Dec 2026): imported stops that look moved, one row each,
 * with Correct (the stop the trade opened with) or Confirm stop (the file's stop was right). Review
 * only: nothing changes until you save, a correction shows its new R first, and a saved grade stays
 * as graded until you grade again.
 */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatR } from "@/lib/format";
import { parsePrice } from "@/lib/grading/engine";
import { correctionPreview, type MovedStopRow } from "@/lib/trades/moved-stop-rows";
import type { StopActions } from "@/components/trade/stop-source";
import { StopPreviewText } from "@/components/trade/stop-source";

const pct = (x: number) => `${x < 0.01 ? x.toFixed(3) : x.toFixed(2)}%`;

/** Why this stop is asked about, as plain figures. */
function reason(row: MovedStopRow): string {
  const c = row.check;
  if (c.reason === "under-one-step") return `The stop is ${c.steps.toFixed(1)} price steps from entry, under one, so it was probably moved.`;
  const cap = c.thresholdPct * 2;
  return `It risked ${pct(c.riskPct)} of balance. ${row.basis === "graded" ? "The risk cap saved with its grade" : "Your smallest allowed risk"} is ${pct(cap)}, so a stop this tight was probably moved.`;
}

type Done = "confirmed" | "corrected";

export function CheckStops({
  rows,
  checked,
  unconfirmed,
  unconfirmedChecked,
  actions,
}: {
  rows: readonly MovedStopRow[];
  /** Trades checked (grading's window: your newest 500 in the selected accounts). */
  checked: number;
  /** Every unconfirmed imported stop in the selected accounts, moved-looking or not. */
  unconfirmed: number;
  /** Of those, how many were among the trades checked. */
  unconfirmedChecked: number;
  actions: StopActions;
}) {
  const [done, setDone] = useState<Record<string, Done>>({});
  const [said, setSaid] = useState("");
  // A saved row leaves the server's list on the next refresh: keep it, in place, so its result, focus
  // and Grade again stay (Codex review of #219, P2).
  const [seen, setSeen] = useState<readonly MovedStopRow[]>(rows);
  const shown = mergeRows(seen, rows, done);
  if (shown !== seen) setSeen(shown);
  const open = shown.filter((r) => !done[r.id]);
  // The server's two counts move together: a stop confirmed or corrected leaves both.
  const others = Math.max(0, unconfirmedChecked - rows.length);
  const unchecked = Math.max(0, unconfirmed - unconfirmedChecked);
  const currentBasis = open.some((r) => r.basis === "current");
  return (
    <section aria-labelledby="stops-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="stops-title" className="type-section-title flex items-center gap-2">
          {open.length ? `${open.length} ${open.length === 1 ? "stop looks" : "stops look"} moved` : "No stops look moved"}
          <InfoTip
            label="How stops are checked"
            text={`An import reads the stop each close was made at, so a stop moved during the trade can make its R far too large. A stop is asked about when its risk is under half of the smallest risk your rules allow (the discretionary cap and drawdown cut included), or, where no risk rule or balance is known, under one price step. Your newest ${checked.toLocaleString("en-GB")} trades in the selected accounts are checked.`}
          />
        </h2>
        <p className="type-body text-muted-foreground">Correct sets the stop the trade opened with. Confirm stop keeps the file&apos;s stop as right. Nothing changes until you choose.</p>
        {others ? (
          <p className="type-label text-muted-foreground">
            {others} other imported {others === 1 ? "stop is" : "stops are"} unconfirmed but {others === 1 ? "doesn't" : "don't"} look moved; confirm {others === 1 ? "it" : "them"} on each trade.
          </p>
        ) : null}
        {unchecked ? (
          <p className="type-label text-warn">
            {unchecked} older unconfirmed {unchecked === 1 ? "stop wasn't" : "stops weren't"} checked: only your newest {checked.toLocaleString("en-GB")} trades are. Narrow the accounts in the header to check {unchecked === 1 ? "it" : "them"}.
          </p>
        ) : null}
        {currentBasis ? (
          <p className="type-label text-muted-foreground">
            Trades you haven&apos;t graded are checked against your risk settings today, since past settings aren&apos;t stored. If your caps were different then, a stop can be asked about that was fine, or one that looks moved can be missed.
          </p>
        ) : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {shown.length ? (
        <ul className="flex flex-col gap-3">
          {shown.map((row) => (
            <StopRow
              key={row.id}
              row={row}
              actions={actions}
              state={done[row.id] ?? null}
              onDone={(s) => {
                setDone((d) => ({ ...d, [row.id]: s }));
                setSaid(`${row.label}: ${s === "confirmed" ? "stop confirmed" : "stop corrected"}.`);
              }}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function StopRow({ row, actions, state, onDone }: { row: MovedStopRow; actions: StopActions; state: Done | null; onDone: (s: Done) => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; conflict?: boolean } | null>(null);
  const inputId = useId();
  const previewId = useId();
  const problemId = useId();
  const correctRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLLIElement>(null);
  const d = row.preview.priceDigits;
  const preview = value.trim() ? correctionPreview(row, parsePrice(value)) : null;

  // Once saved the row's buttons are gone: focus moves to the row that says what happened.
  useEffect(() => {
    if (state) doneRef.current?.focus();
  }, [state]);

  const cancel = () => {
    setEditing(false);
    setValue("");
    setProblem(null);
    requestAnimationFrame(() => correctRef.current?.focus());
  };

  const run = async (call: () => Promise<{ ok: boolean; message?: string; conflict?: boolean }>, next: Done) => {
    setBusy(true);
    setProblem(null);
    const res = await call();
    setBusy(false);
    if (!res.ok) return setProblem({ message: res.message ?? "Couldn't save.", conflict: res.conflict });
    onDone(next);
    router.refresh();
  };

  if (state) {
    return (
      <li ref={doneRef} tabIndex={-1} className="card-surface flex flex-wrap items-center justify-between gap-3 p-4 outline-none focus-visible:outline-2 focus-visible:outline-ring">
        <span className="type-body">
          <Link href={`/trades/${row.id}` as Route} className="underline underline-offset-4">
            {row.label}
          </Link>
          {state === "confirmed" ? ": stop confirmed." : ": stop corrected."}
        </span>
        {state === "corrected" && row.graded ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="type-label text-muted-foreground">Stop changed since graded</span>
            <Link href={`/grade/${row.id}` as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
              Grade again
            </Link>
          </span>
        ) : null}
      </li>
    );
  }

  return (
    <li className="card-surface flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`/trades/${row.id}` as Route} className="type-card-title underline-offset-4 hover:underline">
          {row.label}
        </Link>
        <span className="type-label text-muted-foreground tabular-nums">
          Entry <span className="font-mono text-foreground">{row.entry.toFixed(d)}</span> · File stop <span className="font-mono text-foreground">{row.stop.toFixed(d)}</span>
        </span>
      </div>
      <p className="type-body text-warn">
        {row.r !== null ? `Now ${formatR(row.r)}. ` : ""}
        {reason(row)}
      </p>
      {editing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (preview?.ok) void run(() => actions.correct(row.id, row.rev, value), "corrected");
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              cancel();
            }
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={inputId} className="type-label">
              The stop you opened with
            </label>
            <Input
              id={inputId}
              autoFocus
              inputMode="decimal"
              className="h-9 w-36 font-mono"
              placeholder={row.stop.toFixed(d)}
              value={value}
              aria-describedby={[previewId, problem ? problemId : null].filter(Boolean).join(" ")}
              aria-invalid={(preview && !preview.ok) || problem ? true : undefined}
              onChange={(e) => setValue(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={busy || !preview?.ok}>
              Save stop
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={cancel}>
              Cancel
            </Button>
          </div>
          <StopPreviewText id={previewId} r={row.r} preview={preview} graded={row.graded} />
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button ref={correctRef} type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}>
            Correct
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => actions.confirm(row.id, row.rev), "confirmed")}>
            Confirm stop
          </Button>
        </div>
      )}
      {problem ? (
        <p id={problemId} role="alert" className="type-label flex flex-wrap items-center gap-2 text-warn">
          {problem.message}
          {problem.conflict ? (
            <Button type="button" size="sm" variant="outline" onClick={() => router.refresh()}>
              Reload
            </Button>
          ) : null}
        </p>
      ) : null}
    </li>
  );
}

/** The server's rows in place, with rows saved here kept where they were after the server drops them. */
function mergeRows(seen: readonly MovedStopRow[], rows: readonly MovedStopRow[], done: Readonly<Record<string, Done>>): readonly MovedStopRow[] {
  const fresh = new Map(rows.map((r) => [r.id, r]));
  const out: MovedStopRow[] = [];
  for (const r of seen) {
    const now = fresh.get(r.id);
    if (now) out.push(now);
    else if (done[r.id]) out.push(r);
  }
  for (const r of rows) if (!seen.some((x) => x.id === r.id)) out.push(r);
  return out.length === seen.length && out.every((r, i) => r === seen[i]) ? seen : out;
}
