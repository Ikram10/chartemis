"use client";

import { checkExcursionFills, type ExcursionIssue } from "@chartemis/core";
import { useId, useRef, useState, useTransition } from "react";
import { DataQualityFlag } from "@/components/flags";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "./trade-format";

export interface Excursion {
  readonly mae: number;
  readonly mfe: number;
}

export type SaveExcursion = (value: Excursion | null) => Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }>;

export interface ExcursionFieldProps {
  readonly direction: "long" | "short";
  /** Every opening and closing fill's price: Q6 is checked against each one (Q129). */
  readonly entries: readonly number[];
  readonly exits: readonly number[];
  /** The stored values, or null when none are recorded. */
  readonly value: Excursion | null;
  /** Saves (or clears, with null). Without it the field is read only. */
  readonly onSave?: SaveExcursion;
  /** Lab states: open the form on load with these typed values. */
  readonly initialDraft?: { readonly mae: string; readonly mfe: string };
}

/** Each issue in words, with the fill price it is measured against. */
function reason(issue: ExcursionIssue, long: boolean, prices: { bestExit: number; worstExit: number; bestEntry: number; worstEntry: number }) {
  const atOr = (good: boolean) => (good === long ? "at or above" : "at or below");
  switch (issue) {
    case "mfe-worse-than-exit":
      return `MFE must be ${atOr(true)} the best exit, ${formatPrice(prices.bestExit)}.`;
    case "mfe-worse-than-entry":
      return `MFE must be ${atOr(true)} the entry, ${formatPrice(prices.bestEntry)}.`;
    case "mae-better-than-entry":
      return `MAE must be ${atOr(false)} the entry, ${formatPrice(prices.worstEntry)}.`;
    case "mae-better-than-exit":
      return `MAE must be ${atOr(false)} the worst exit, ${formatPrice(prices.worstExit)}.`;
  }
}

const parsePrice = (s: string): number | null => {
  const t = s.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * MAE / MFE on the Stats tab (Phase 4B-iii-b): entered by hand, since Phase 4 has no price data.
 * Typed values are checked against every fill as you type (Q6 on every fill, Q129). A value that
 * breaks it can't be saved and says why (Q128); a stored value that breaks it shows the
 * data-quality flag in place of the numbers (design-direction §3).
 */
export function ExcursionField({ direction, entries, exits, value, onSave, initialDraft }: ExcursionFieldProps) {
  const id = useId();
  const long = direction === "long";
  const [editing, setEditing] = useState(Boolean(initialDraft));
  const [mae, setMae] = useState(initialDraft?.mae ?? (value ? formatPrice(value.mae) : ""));
  const [mfe, setMfe] = useState(initialDraft?.mfe ?? (value ? formatPrice(value.mfe) : ""));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const editRef = useRef<HTMLButtonElement>(null);
  const maeRef = useRef<HTMLInputElement>(null);

  const best = long ? Math.max : Math.min;
  const worst = long ? Math.min : Math.max;
  const prices = { bestExit: best(...exits), worstExit: worst(...exits), bestEntry: best(...entries), worstEntry: worst(...entries) };

  const stored = value ? checkExcursionFills({ direction, entries, exits, mae: value.mae, mfe: value.mfe }) : null;

  if (!editing) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        {value === null ? (
          <span className="type-label text-muted-foreground">Not recorded</span>
        ) : stored && !stored.ok ? (
          <DataQualityFlag issues={stored.issues} />
        ) : (
          <span className="font-mono text-[13px] tabular-nums">
            {formatPrice(value.mae)} / {formatPrice(value.mfe)}
          </span>
        )}
        {onSave ? (
          <Button
            ref={editRef}
            variant="ghost"
            size="xs"
            aria-label={value === null ? "Add MAE and MFE" : "Edit MAE and MFE"}
            onClick={() => {
              setEditing(true);
              setError(null);
              requestAnimationFrame(() => maeRef.current?.focus());
            }}
          >
            {value === null ? "Add" : "Edit"}
          </Button>
        ) : null}
      </span>
    );
  }

  const maeN = parsePrice(mae);
  const mfeN = parsePrice(mfe);
  const typed = { mae: mae.trim() !== "", mfe: mfe.trim() !== "" };
  const shape = [typed.mae && maeN === null ? "MAE must be a price, such as 1.08390." : null, typed.mfe && mfeN === null ? "MFE must be a price, such as 1.08460." : null].filter(
    (m): m is string => m !== null,
  );
  const check = maeN !== null && mfeN !== null ? checkExcursionFills({ direction, entries, exits, mae: maeN, mfe: mfeN }) : null;
  const problems = [...shape, ...(check && !check.ok ? check.issues.map((i) => reason(i, long, prices)) : [])];
  const canSave = check?.ok === true && !pending;
  const maeBad = (typed.mae && maeN === null) || (check && !check.ok && check.issues.some((i) => i.startsWith("mae")));
  const mfeBad = (typed.mfe && mfeN === null) || (check && !check.ok && check.issues.some((i) => i.startsWith("mfe")));

  const close = () => {
    setEditing(false);
    setError(null);
    requestAnimationFrame(() => editRef.current?.focus());
  };
  const save = (next: Excursion | null) =>
    start(async () => {
      if (!onSave) return;
      const res = await onSave(next);
      if (res.ok) close();
      else setError(res.message);
    });

  return (
    <form
      className="flex flex-col gap-2"
      aria-label="MAE and MFE"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) save({ mae: maeN!, mfe: mfeN! });
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <label htmlFor={`${id}-mae`} className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground">MAE</span>
          <Input
            ref={maeRef}
            id={`${id}-mae`}
            inputMode="decimal"
            autoComplete="off"
            className="h-9 font-mono tabular-nums"
            aria-invalid={maeBad || undefined}
            aria-describedby={problems.length ? `${id}-problems` : undefined}
            value={mae}
            onChange={(e) => setMae(e.target.value)}
          />
        </label>
        <label htmlFor={`${id}-mfe`} className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground">MFE</span>
          <Input
            id={`${id}-mfe`}
            inputMode="decimal"
            autoComplete="off"
            className="h-9 font-mono tabular-nums"
            aria-invalid={mfeBad || undefined}
            aria-describedby={problems.length ? `${id}-problems` : undefined}
            value={mfe}
            onChange={(e) => setMfe(e.target.value)}
          />
        </label>
      </div>
      <p className="type-label text-muted-foreground">The worst (MAE) and best (MFE) prices while the trade was open. Checked against every fill.</p>
      <ul id={`${id}-problems`} aria-live="polite" className="type-label flex flex-col gap-0.5 text-ochre empty:hidden">
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
        {error ? <li>{error}</li> : null}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={!canSave}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={close}>
          Cancel
        </Button>
        {value !== null ? (
          <Button type="button" variant="ghost" size="sm" className="ml-auto" disabled={pending} onClick={() => save(null)}>
            Clear
          </Button>
        ) : null}
      </div>
    </form>
  );
}
