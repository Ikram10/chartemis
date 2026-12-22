"use client";

/**
 * Check stops (premium plan D4, Ikram 17 Dec 2026): imported stops that look moved, one row each,
 * with Correct (the stop the trade opened with) or Confirm stop (the file's stop was right). Review
 * only: nothing changes until you save, a correction shows its new R first, and a saved grade stays
 * as graded until you grade again.
 */
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatR } from "@/lib/format";
import { parsePrice } from "@/lib/grading/engine";
import { correctionPreview, movedStopReason, type MissingStopRow, type MovedStopRow } from "@/lib/trades/moved-stop-rows";
import type { StopActions } from "@/components/trade/stop-source";
import { StopPreviewText } from "@/components/trade/stop-source";

type Done = "confirmed" | "corrected";

export function CheckStops({
  rows,
  unconfirmed,
  unconfirmedChecked,
  missing = [],
  missingUnread = 0,
  actions,
}: {
  rows: readonly MovedStopRow[];
  /** Every unconfirmed imported stop in the selected accounts, moved-looking or not. */
  unconfirmed: number;
  /** Of those, how many were checked (the newest 500). */
  unconfirmedChecked: number;
  /** Trades with no usable stop, winners first. */
  missing?: readonly MissingStopRow[];
  /** Older ones not listed (the newest 500 are). */
  missingUnread?: number;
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
    <div className="flex flex-col gap-8">
    <section aria-labelledby="stops-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="stops-title" className="type-section-title flex items-center gap-2">
          {open.length ? `${open.length} ${open.length === 1 ? "stop looks" : "stops look"} moved` : "No stops look moved"}
          <InfoTip
            label="How stops are checked"
            text={`An import reads the stop each close was made at, so a stop moved during the trade can make its R far too large. A stop is asked about when its risk is under half of the smallest risk your rules allow (the discretionary cap and drawdown cut included), or, where no risk rule or balance is known, under one price step. ${unchecked ? `Your newest ${unconfirmedChecked.toLocaleString("en-GB")} unconfirmed stops` : "Every unconfirmed stop"} in the selected accounts ${unchecked ? "are" : "is"} checked.`}
          />
        </h2>
        <p className="type-body text-muted-foreground">Correct sets the stop the trade opened with. Confirm stop keeps the file&apos;s stop as right. Nothing changes until you choose.</p>
        {others ? (
          <p className="type-label text-muted-foreground">
            {others} other imported {others === 1 ? "stop is" : "stops are"} unconfirmed but {others === 1 ? "doesn't" : "don't"} look moved.{" "}
            <Link href={"/trades?stop=unconfirmed" as Route} className="text-foreground underline underline-offset-2 hover:no-underline">
              Review and confirm them together
            </Link>
          </p>
        ) : null}
        {unchecked ? (
          <p className="type-label text-warn">
            {unchecked} older unconfirmed {unchecked === 1 ? "stop wasn't" : "stops weren't"} checked: only your newest {unconfirmedChecked.toLocaleString("en-GB")} are. Confirm some of these, or narrow the accounts in the header to check {unchecked === 1 ? "it" : "them"}.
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
    <MissingStops rows={missing} unread={missingUnread} actions={actions} />
    </div>
  );
}

/**
 * Trades with no usable stop: no stop means no R, so a winner here is left out of every R figure. The
 * stop typed is the one the trade opened with, saved as Correct is, with its R shown first.
 */
function MissingStops({ rows, unread, actions }: { rows: readonly MissingStopRow[]; unread: number; actions: StopActions }) {
  const [done, setDone] = useState<Record<string, Done>>({});
  const [said, setSaid] = useState("");
  const [seen, setSeen] = useState<readonly MissingStopRow[]>(rows);
  const shown = mergeRows(seen, rows, done);
  if (shown !== seen) setSeen(shown);
  if (!shown.length) return null;
  const open = shown.filter((r) => !done[r.id]);
  const winners = open.filter((r) => r.winner).length;
  return (
    <section id="no-stop" aria-labelledby="no-stop-title" className="flex scroll-mt-24 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="no-stop-title" className="type-section-title">
          {open.length ? `${open.length} ${open.length === 1 ? "trade needs its" : "trades need their"} initial stop` : "Every trade listed has a stop"}
        </h2>
        {open.length ? (
          <p className="type-body text-muted-foreground">
            With no usable stop a trade has no R, so it is left out of every figure in R.{winners ? ` ${winners} of these ${winners === 1 ? "is a winner" : "are winners"}.` : ""}
          </p>
        ) : null}
        {unread ? <p className="type-label text-warn">{unread} older {unread === 1 ? "trade isn't" : "trades aren't"} listed: these are the newest. Give some of these a stop to see more.</p> : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      <ul className="flex flex-col gap-3">
        {shown.map((row) => (
          <MissingRow
            key={row.id}
            row={row}
            actions={actions}
            done={Boolean(done[row.id])}
            onDone={() => {
              setDone((d) => ({ ...d, [row.id]: "corrected" }));
              setSaid(`${row.label}: initial stop saved.`);
            }}
          />
        ))}
      </ul>
    </section>
  );
}

function MissingRow({ row, actions, done, onDone }: { row: MissingStopRow; actions: StopActions; done: boolean; onDone: () => void }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; conflict?: boolean } | null>(null);
  const id = useId();
  const doneRef = useRef<HTMLLIElement>(null);
  const preview = value.trim() ? correctionPreview(row, parsePrice(value)) : null;
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  if (done) return <SavedRow ref={doneRef} id={row.id} label={row.label} words="initial stop saved" regrade={row.graded} />;
  return (
    <li className="card-surface flex flex-col gap-3 p-4">
      <RowHead id={row.id} label={row.label} entry={row.entry} stop={row.fileStop} digits={row.preview.priceDigits} />
      <p className="type-body text-warn">
        {row.fileStop === null ? "No stop on this trade." : Math.abs(row.fileStop - row.entry) < 1e-9 ? "Its stop equals the entry, so it was probably moved to breakeven." : "Its stop is on the profit side of entry, so it was probably moved."}
      </p>
      {row.typed ? (
        <div>
          <Link href={`/trades/${row.id}/edit` as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Edit trade
          </Link>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!preview?.ok || busy) return;
            setBusy(true);
            setProblem(null);
            const res = await actions.correct(row.id, row.rev, value).catch(() => ({ ok: false as const, message: "That didn't work. Check your connection and try again.", conflict: false }));
            setBusy(false);
            if (!res.ok) return setProblem({ message: res.message, conflict: res.conflict });
            onDone();
            router.refresh();
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${id}-stop`} className="type-label">
              The stop you opened with
            </label>
            <Input
              id={`${id}-stop`}
              inputMode="decimal"
              className="h-9 w-36 font-mono"
              value={value}
              aria-describedby={[`${id}-preview`, problem ? `${id}-problem` : null].filter(Boolean).join(" ")}
              aria-invalid={(preview && !preview.ok) || problem ? true : undefined}
              onChange={(e) => setValue(e.target.value)}
            />
            <Button type="submit" size="sm" variant="outline" disabled={busy || !preview?.ok}>
              Save stop
            </Button>
          </div>
          <StopPreviewText id={`${id}-preview`} r={null} preview={preview} graded={row.graded} />
          {problem ? <RowProblem id={`${id}-problem`} problem={problem} onReload={() => router.refresh()} /> : null}
        </form>
      )}
    </li>
  );
}

function RowHead({ id, label, entry, stop, digits }: { id: string; label: string; entry: number; stop: number | null; digits: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <Link href={`/trades/${id}` as Route} className="type-card-title underline-offset-4 hover:underline">
        {label}
      </Link>
      <span className="type-label text-muted-foreground tabular-nums">
        Entry <span className="font-mono text-foreground">{entry.toFixed(digits)}</span>
        {stop === null ? null : (
          <>
            {" "}
            · File stop <span className="font-mono text-foreground">{stop.toFixed(digits)}</span>
          </>
        )}
      </span>
    </div>
  );
}

function SavedRow({ ref, id, label, words, regrade }: { ref: React.Ref<HTMLLIElement>; id: string; label: string; words: string; regrade: boolean }) {
  return (
    <li ref={ref} tabIndex={-1} className="card-surface flex flex-wrap items-center justify-between gap-3 p-4 outline-none focus-visible:outline-2 focus-visible:outline-ring">
      <span className="type-body">
        <Link href={`/trades/${id}` as Route} className="underline underline-offset-4">
          {label}
        </Link>
        : {words}.
      </span>
      {regrade ? (
        <span className="flex flex-wrap items-center gap-2">
          <span className="type-label text-muted-foreground">Stop changed since graded</span>
          <Link href={`/grade/${id}` as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Grade again
          </Link>
        </span>
      ) : null}
    </li>
  );
}

function RowProblem({ id, problem, onReload }: { id: string; problem: { message: string; conflict?: boolean }; onReload: () => void }) {
  return (
    <p id={id} role="alert" className="type-label flex flex-wrap items-center gap-2 text-warn">
      {problem.message}
      {problem.conflict ? (
        <Button type="button" size="sm" variant="outline" onClick={onReload}>
          Reload
        </Button>
      ) : null}
    </p>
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

  if (state) return <SavedRow ref={doneRef} id={row.id} label={row.label} words={state === "confirmed" ? "stop confirmed" : "stop corrected"} regrade={state === "corrected" && row.graded} />;

  return (
    <li className="card-surface flex flex-col gap-3 p-4">
      <RowHead id={row.id} label={row.label} entry={row.entry} stop={row.stop} digits={d} />
      <p className="type-body text-warn">
        {row.r !== null ? `Now ${formatR(row.r)}. ` : ""}
        {movedStopReason(row)}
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
      {problem ? <RowProblem id={problemId} problem={problem} onReload={() => router.refresh()} /> : null}
    </li>
  );
}

/** The server's rows in place, with rows saved here kept where they were after the server drops them. */
function mergeRows<T extends { readonly id: string }>(seen: readonly T[], rows: readonly T[], done: Readonly<Record<string, Done>>): readonly T[] {
  const fresh = new Map(rows.map((r) => [r.id, r]));
  const out: T[] = [];
  for (const r of seen) {
    const now = fresh.get(r.id);
    if (now) out.push(now);
    else if (done[r.id]) out.push(r);
  }
  for (const r of rows) if (!seen.some((x) => x.id === r.id)) out.push(r);
  return out.length === seen.length && out.every((r, i) => r === seen[i]) ? seen : out;
}
