"use client";

import { checkExcursionFills, type ExcursionIssue } from "@chartemis/core";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { DataQualityFlag } from "@/components/flags";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "./price-format";

export interface Excursion {
  readonly mae: number;
  readonly mfe: number;
}

export type SaveExcursion = (value: Excursion | null) => Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string; readonly conflict?: boolean }>;

export interface ExcursionFieldProps {
  readonly direction: "long" | "short";
  /** Every opening and closing fill's price: Q6 is checked against each one (Q129). */
  readonly entries: readonly number[];
  readonly exits: readonly number[];
  /** The stop, when usable: a typed price far beyond it is probably a typo. */
  readonly stop?: number | null;
  /** Decimals a price may have (5 for EUR/USD). */
  readonly digits?: number;
  /** The stored values, or null when none are recorded. */
  readonly value: Excursion | null;
  /** Saves (or clears, with null). Without it the field is read only. */
  readonly onSave?: SaveExcursion;
  /** Lab states: open the form on load with these typed values. */
  readonly initialDraft?: { readonly mae: string; readonly mfe: string };
  /** Told when the form opens and closes, so the row can line its label up with the inputs. */
  readonly onEditingChange?: (editing: boolean) => void;
  /** After a conflict (the trade changed elsewhere), reads the trade again. */
  readonly onReload?: () => void;
  /** A line shown above Save, such as what saving ends. */
  readonly note?: string;
}

interface FillPrices {
  readonly bestExit: number;
  readonly worstExit: number;
  readonly bestEntry: number;
  readonly worstEntry: number;
  readonly oneExit: boolean;
  readonly oneEntry: boolean;
}

/** Each Q6 issue in words, with the fill price it is measured against. */
function reason(issue: ExcursionIssue, long: boolean, p: FillPrices, fmt: (n: number) => string) {
  const atOr = (favourable: boolean) => (favourable === long ? "at or above" : "at or below");
  const exit = (which: "best" | "worst") => (p.oneExit ? "the exit" : `the ${which} exit`);
  // With scale-in fills, name which entry: the highest or the lowest, by direction.
  const entry = (favourable: boolean) => (p.oneEntry ? "the entry" : favourable === long ? "the highest entry" : "the lowest entry");
  switch (issue) {
    case "mfe-worse-than-exit":
      return `MFE must be ${atOr(true)} ${exit("best")}, ${fmt(p.bestExit)}.`;
    case "mfe-worse-than-entry":
      return `MFE must be ${atOr(true)} ${entry(true)}, ${fmt(p.bestEntry)}.`;
    case "mae-better-than-entry":
      return `MAE must be ${atOr(false)} ${entry(false)}, ${fmt(p.worstEntry)}.`;
    case "mae-better-than-exit":
      return `MAE must be ${atOr(false)} ${exit("worst")}, ${fmt(p.worstExit)}.`;
  }
}

/** The one limit that binds a field: the stricter of its entry and exit limits. */
function binding(issues: readonly ExcursionIssue[], field: "mae" | "mfe", long: boolean, p: FillPrices): ExcursionIssue | null {
  const mine = issues.filter((i) => i.startsWith(field));
  if (mine.length < 2) return mine[0] ?? null;
  // MFE: the more favourable fill binds; MAE: the more adverse one.
  const priceOf = (i: ExcursionIssue) => ({ "mfe-worse-than-exit": p.bestExit, "mfe-worse-than-entry": p.bestEntry, "mae-better-than-entry": p.worstEntry, "mae-better-than-exit": p.worstExit })[i];
  const favourable = field === "mfe" ? long : !long;
  return [...mine].sort((a, b) => (favourable ? priceOf(b) - priceOf(a) : priceOf(a) - priceOf(b)))[0]!;
}

/** MAE problems first, as the inputs read MAE then MFE. */
const ISSUE_ORDER: readonly ExcursionIssue[] = ["mae-better-than-entry", "mae-better-than-exit", "mfe-worse-than-entry", "mfe-worse-than-exit"];

const fillPrices = (long: boolean, entries: readonly number[], exits: readonly number[]): FillPrices => {
  const best = long ? Math.max : Math.min;
  const worst = long ? Math.min : Math.max;
  return { bestExit: best(...exits), worstExit: worst(...exits), bestEntry: best(...entries), worstEntry: worst(...entries), oneExit: new Set(exits).size === 1, oneEntry: new Set(entries).size === 1 };
};

/** A price with at most `digits` decimals, positive; null otherwise. */
const parsePrice = (s: string, digits: number): number | null => {
  const t = s.trim().replace(",", ".");
  if (!new RegExp(`^\\d+(\\.\\d{1,${digits}})?$`).test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * MAE / MFE on the Stats tab (Phase 4B-iii-b): entered by hand, since Phase 4 has no price data.
 * Typed values are checked against every fill once both are typed (Q6 on every fill, Q129). A value
 * that breaks it can't be saved and says why (Q128); a stored value that breaks it shows the
 * data-quality flag in place of the numbers (design-direction §3).
 */
export function ExcursionField({ direction, entries, exits, stop = null, digits = 5, value, onSave, initialDraft, onEditingChange, onReload, note }: ExcursionFieldProps) {
  const id = useId();
  const fmt = (n: number) => formatPrice(n, digits);
  const long = direction === "long";
  const stored = (v: Excursion | null, key: keyof Excursion) => (v ? fmt(v[key]) : "");
  const [editing, setEditingState] = useState(Boolean(initialDraft));
  const [mae, setMae] = useState(initialDraft?.mae ?? stored(value, "mae"));
  const [mfe, setMfe] = useState(initialDraft?.mfe ?? stored(value, "mfe"));
  // A malformed price is pointed out once the field is left (or Save is tried), never mid-typing.
  const [touched, setTouched] = useState({ mae: Boolean(initialDraft), mfe: Boolean(initialDraft) });
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<{ message: string; conflict: boolean } | null>(null);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  const editRef = useRef<HTMLButtonElement>(null);
  const maeRef = useRef<HTMLInputElement>(null);

  if (!entries.length || !exits.length) return <span className="type-label text-muted-foreground">Needs the trade&apos;s fills</span>;

  const prices = fillPrices(long, entries, exits);
  const setEditing = (next: boolean) => {
    setEditingState(next);
    onEditingChange?.(next);
  };
  // Every open starts from what is stored, so an abandoned draft never comes back.
  const open = () => {
    setMae(stored(value, "mae"));
    setMfe(stored(value, "mfe"));
    setTouched({ mae: false, mfe: false });
    setConfirmClear(false);
    setError(null);
    setStatus("");
    setEditing(true);
    requestAnimationFrame(() => maeRef.current?.focus());
  };
  const close = () => {
    if (pending) return;
    setEditing(false);
    setConfirmClear(false);
    setError(null);
    requestAnimationFrame(() => editRef.current?.focus());
  };

  // One status region in both states, so "saved" is announced (a region added with its text often isn't).
  const statusRegion = (
    <span role="status" className="sr-only">
      {status}
    </span>
  );

  if (!editing) {
    // A stored value the check can't read is shown as a data-quality problem, never a crash.
    let check: ReturnType<typeof checkExcursionFills> | null = null;
    if (value) {
      try {
        check = checkExcursionFills({ direction, entries, exits, mae: value.mae, mfe: value.mfe });
      } catch {
        check = { ok: false, flag: "data-quality", issues: [] };
      }
    }
    return (
      <span className="flex flex-wrap items-center gap-2">
        {statusRegion}
        {value === null ? (
          <span className="type-label text-muted-foreground">Not recorded</span>
        ) : check && !check.ok ? (
          <DataQualityFlag
            issues={check.issues}
            detail={
              <ul className="flex flex-col gap-1">
                {[...check.issues]
                  .sort((a, b) => ISSUE_ORDER.indexOf(a) - ISSUE_ORDER.indexOf(b))
                  .map((issue) => (
                    <li key={issue}>{reason(issue, long, prices, fmt)}</li>
                  ))}
                <li>
                  Recorded: {fmt(value.mae)} / {fmt(value.mfe)}
                </li>
              </ul>
            }
          />
        ) : (
          <span className="font-mono text-[13px] tabular-nums">
            {fmt(value.mae)} / {fmt(value.mfe)}
          </span>
        )}
        {onSave ? (
          <Button ref={editRef} variant="ghost" size="xs" aria-label={value === null ? "Add MAE and MFE" : "Edit MAE and MFE"} onClick={open}>
            {value === null ? <Plus aria-hidden data-icon="inline-start" strokeWidth={1.5} /> : <Pencil aria-hidden data-icon="inline-start" strokeWidth={1.5} />}
            {value === null ? "Add" : "Edit"}
          </Button>
        ) : null}
      </span>
    );
  }

  const maeN = parsePrice(mae, digits);
  const mfeN = parsePrice(mfe, digits);
  const typed = { mae: mae.trim() !== "", mfe: mfe.trim() !== "" };
  const shapeMsg = (field: "MAE" | "MFE") => `${field} must be a price with up to ${digits} decimals, such as ${fmt(prices.worstEntry)}.`;
  const maeShape = typed.mae && touched.mae && maeN === null;
  const mfeShape = typed.mfe && touched.mfe && mfeN === null;
  const check = maeN !== null && mfeN !== null ? checkExcursionFills({ direction, entries, exits, mae: maeN, mfe: mfeN }) : null;
  const issues = check && !check.ok ? [...check.issues].sort((a, b) => ISSUE_ORDER.indexOf(a) - ISSUE_ORDER.indexOf(b)) : [];
  // Each field says its one binding problem, once it has been left (or Save tried).
  const maeIssue = touched.mae ? binding(issues, "mae", long, prices) : null;
  const mfeIssue = touched.mfe ? binding(issues, "mfe", long, prices) : null;
  const problems = [maeShape ? shapeMsg("MAE") : null, maeIssue ? reason(maeIssue, long, prices, fmt) : null, mfeShape ? shapeMsg("MFE") : null, mfeIssue ? reason(mfeIssue, long, prices, fmt) : null].filter(
    (m): m is string => m !== null,
  );
  // A price far beyond the trade's own range is probably a typo: said, never blocked.
  const span = Math.max(stop !== null ? Math.abs(stop - prices.worstEntry) : 0, ...[...entries, ...exits].map((p) => Math.abs(p - prices.worstEntry)));
  const far = (n: number | null) => n !== null && span > 0 && Math.abs(n - prices.worstEntry) > 10 * span;
  const warnings = [far(maeN) ? `MAE is far from the entry (${fmt(maeN!)}). Check for a typo.` : null, far(mfeN) ? `MFE is far from the entry (${fmt(mfeN!)}). Check for a typo.` : null].filter(
    (w): w is string => w !== null,
  );
  const hint = typed.mae !== typed.mfe ? "Add both MAE and MFE to save." : null;
  const canSave = check?.ok === true && !pending && !error?.conflict;
  const maeBad = maeShape || maeIssue !== null;
  const mfeBad = mfeShape || mfeIssue !== null;

  const save = (next: Excursion | null) =>
    start(async () => {
      if (!onSave) return;
      const res = await onSave(next);
      if (res.ok) {
        setStatus(next ? "MAE and MFE saved." : "MAE and MFE cleared.");
        setEditing(false);
        setConfirmClear(false);
        setError(null);
        requestAnimationFrame(() => editRef.current?.focus());
      } else setError({ message: res.message, conflict: Boolean(res.conflict) });
    });

  return (
    <form
      className="flex flex-col gap-2"
      aria-label="MAE and MFE"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched({ mae: true, mfe: true });
        if (canSave) save({ mae: maeN!, mfe: mfeN! });
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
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
            className="h-9 font-mono text-[13px] tabular-nums md:text-[13px]"
            aria-invalid={maeBad || undefined}
            aria-describedby={`${id}-help ${id}-problems`}
            value={mae}
            onChange={(e) => {
              setMae(e.target.value);
              setError(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, mae: true }))}
          />
        </label>
        <label htmlFor={`${id}-mfe`} className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground">MFE</span>
          <Input
            id={`${id}-mfe`}
            inputMode="decimal"
            autoComplete="off"
            className="h-9 font-mono text-[13px] tabular-nums md:text-[13px]"
            aria-invalid={mfeBad || undefined}
            aria-describedby={`${id}-help ${id}-problems`}
            value={mfe}
            onChange={(e) => {
              setMfe(e.target.value);
              setError(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, mfe: true }))}
          />
        </label>
      </div>
      <p id={`${id}-help`} className="type-label text-muted-foreground">
        The worst (MAE) and best (MFE) prices while the trade was open. Checked against every fill.
      </p>
      {/* Always in the layout, so the first problem is announced (a hidden live region is not). */}
      <div id={`${id}-problems`} aria-live="polite" className="type-label flex flex-col gap-0.5">
        {problems.map((p) => (
          <p key={p} className="text-ochre">
            {p}
          </p>
        ))}
        {warnings.map((w) => (
          <p key={w} className="text-ochre">
            {w}
          </p>
        ))}
        {hint && !problems.length ? <p className="text-muted-foreground">{hint}</p> : null}
        {error ? <p className="text-ochre">{error.message}</p> : null}
      </div>
      {statusRegion}
      {note ? <p className="type-label text-muted-foreground">{note}</p> : null}
      {confirmClear ? (
        <div role="group" aria-label="Clear MAE and MFE?" className="flex flex-wrap items-center gap-2">
          <span className="type-label">Clear MAE and MFE?</span>
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => save(null)} autoFocus>
            <Trash2 aria-hidden data-icon="inline-start" strokeWidth={1.5} /> Clear
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
            Keep
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={!canSave}>
            {pending ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={close}>
            Cancel
          </Button>
          {error?.conflict && onReload ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onReload();
                close();
              }}
            >
              Reload
            </Button>
          ) : null}
          {value !== null ? (
            <Button type="button" variant="outline" size="sm" className="ml-auto" disabled={pending} onClick={() => setConfirmClear(true)}>
              <Trash2 aria-hidden data-icon="inline-start" strokeWidth={1.5} /> Clear
            </Button>
          ) : null}
        </div>
      )}
    </form>
  );
}
