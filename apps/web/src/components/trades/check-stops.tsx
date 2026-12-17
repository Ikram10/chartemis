"use client";

/**
 * Check stops (premium plan D4, Ikram 17 Dec 2026): imported stops that look moved, one row each,
 * with Keep the file's stop (confirms it) or Correct (the stop the trade opened with). Review only:
 * nothing changes until you save, a correction shows its new R first, and a saved grade stays as
 * graded until you re-grade.
 */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatR } from "@/lib/format";
import { parsePrice } from "@/lib/grading/engine";
import { correctionPreview, type MovedStopRow } from "@/lib/trades/moved-stop-rows";
import type { StopActions } from "@/components/trade/stop-source";

const pct = (x: number) => `${x < 0.01 ? x.toFixed(3) : x.toFixed(2)}%`;

function reason(row: MovedStopRow): string {
  const c = row.check;
  if (c.reason === "under-one-step") return `The stop is ${c.steps.toFixed(1)} of a step from entry, under one step of this instrument.`;
  const basis = row.basis === "graded" ? "the risk cap saved with its grade" : "the smallest risk your settings allow today";
  return `It risked ${pct(c.riskPct)} of balance, under half of ${basis} (${pct(c.thresholdPct * 2)}).`;
}

export function CheckStops({ rows, checked, hasRiskRule, actions }: { rows: readonly MovedStopRow[]; checked: number; hasRiskRule: boolean; actions: StopActions }) {
  const [done, setDone] = useState<Record<string, "kept" | "corrected">>({});
  const open = rows.filter((r) => !done[r.id]);
  return (
    <section aria-labelledby="stops-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="stops-title" className="type-section-title">
          {open.length ? `${open.length} ${open.length === 1 ? "stop looks" : "stops look"} moved` : "No stops look moved"}
        </h2>
        <p className="type-body text-muted-foreground">
          An import reads the stop each close was made at, so a stop moved during the trade can make its R far too large. These are checked against{" "}
          {hasRiskRule ? "half of the smallest risk your rules allow" : "one step of each instrument, since you have no risk rule"}, over your newest {checked.toLocaleString("en-GB")} trades in the selected accounts. Nothing changes until you choose.
        </p>
      </div>
      {rows.length ? (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <StopRow key={row.id} row={row} actions={actions} state={done[row.id] ?? null} onDone={(s) => setDone((d) => ({ ...d, [row.id]: s }))} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function StopRow({ row, actions, state, onDone }: { row: MovedStopRow; actions: StopActions; state: "kept" | "corrected" | null; onDone: (s: "kept" | "corrected") => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; conflict?: boolean } | null>(null);
  const inputId = useId();
  const previewId = useId();
  const d = row.preview.priceDigits;
  const typed = value.trim() ? parsePrice(value) : null;
  const preview = value.trim() ? correctionPreview(row, typed) : null;

  const run = async (call: () => Promise<{ ok: boolean; message?: string; conflict?: boolean }>, next: "kept" | "corrected") => {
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
      <li className="card-surface flex flex-wrap items-center justify-between gap-3 p-4" role="status">
        <span className="type-body">
          <Link href={`/trades/${row.id}` as Route} className="underline underline-offset-4">
            {row.label}
          </Link>
          {state === "kept" ? ": the file's stop is confirmed." : ": stop corrected."}
        </span>
        {state === "corrected" && row.graded ? (
          <Link href={`/grade/${row.id}` as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Stop changed since graded · Re-grade
          </Link>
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
          {row.r !== null ? (
            <>
              {" "}
              · Now <span className="text-foreground">{formatR(row.r)}</span>
            </>
          ) : null}
        </span>
      </div>
      <p className="type-body text-warn">{reason(row)}</p>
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
              setEditing(false);
              setProblem(null);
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
              aria-describedby={previewId}
              aria-invalid={preview && !preview.ok ? true : undefined}
              onChange={(e) => setValue(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={busy || !preview?.ok}>
              Save stop
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
          <p id={previewId} aria-live="polite" className="type-label text-muted-foreground">
            {!preview
              ? "Type the initial stop to see the new R before you save."
              : preview.ok
                ? `R ${row.r !== null ? formatR(row.r) : "none"} → ${formatR(preview.r)}. Net is unchanged. The Dashboard, Reports and expectancy use the new R${row.graded ? "; this trade's saved grade, and the model and rule figures built from it, keep the R as graded until you re-grade" : ""}.`
                : preview.reason === "wrong-side"
                  ? "The stop must be on the loss side of the entry."
                  : preview.reason === "no-pip-value"
                    ? "This instrument has no pip value in your account's currency, so its R can't be worked out."
                    : "Type the stop as a price."}
          </p>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}>
            Correct
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => actions.confirm(row.id, row.rev), "kept")}>
            Keep the file&apos;s stop
          </Button>
        </div>
      )}
      {problem ? (
        <p role="alert" className="type-label flex flex-wrap items-center gap-2 text-warn">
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
