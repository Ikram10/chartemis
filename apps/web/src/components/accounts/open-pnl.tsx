"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { usePrivacy } from "@/components/settings/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/accounts/actions";
import { callAction } from "@/lib/accounts/call-action";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { OPEN_STALE_MINUTES, parseOpenInput, type OpenAsk, type OpenEntry, type OpenInput } from "@/lib/accounts/open-equity";
import { formatMoney, MASK } from "@/lib/view-mode";

/** Saving and forgetting an entry. The app passes its server actions; the lab passes none (nothing is kept). */
export interface OpenPnlActions {
  readonly save: (accountId: string, input: OpenInput) => Promise<ActionResult>;
  readonly clear: (accountId: string) => Promise<ActionResult>;
}

const FIELDS: Readonly<Record<OpenAsk, { label: string; hint: string }>> = {
  dayStartEquity: { label: "Equity at the firm's reset", hint: "Optional. Leave empty if nothing was open at the reset." },
  highestEquityToday: { label: "Highest equity since the firm's reset", hint: "Optional; your daily loss trails it. Without it the room shows as “up to”." },
  highestEquity: { label: "Highest equity since the account started", hint: "Optional; your max loss trails it. Without it the room shows as “up to”. Enter it again each day." },
};

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 30_000);
  return () => clearInterval(timer);
}
const minuteNow = () => Math.floor(Date.now() / 60_000);

/**
 * Open P&L typed by hand for an account whose firm limit is measured from equity (audit P0-5).
 * Until it is typed the limit has no number; once typed, the line says when, and it can be changed
 * or cleared. Kept in this browser until the firm's next daily reset.
 */
export function OpenPnl({
  accountId,
  accountName,
  currency,
  zone,
  asks,
  entry,
  actions,
  nowMs,
}: {
  accountId: string;
  accountName: string;
  currency: Currency;
  zone: string;
  asks: readonly OpenAsk[];
  entry: OpenEntry | null;
  actions?: OpenPnlActions;
  /** The lab's fixed clock, so the entry's age doesn't follow the real time. */
  nowMs?: number;
}) {
  const hidden = usePrivacy();
  const router = useRouter();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<keyof OpenInput, string>>({ pnl: "", dayStartEquity: "", highestEquityToday: "", highestEquity: "" });
  const [problem, setProblem] = useState<{ field?: keyof OpenInput; message: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const first = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const liveMinute = useSyncExternalStore(subscribe, minuteNow, () => null);
  const minute = nowMs === undefined ? liveMinute : Math.floor(nowMs / 60_000);

  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);

  const money = (v: number) => (hidden ? MASK : formatMoney(v, CURRENCY_SYMBOL[currency], { signed: true, digits: 0 }));
  const plain = (v: number | null) => (v === null ? "" : String(v));

  const begin = () => {
    setValues({ pnl: entry ? plain(entry.pnl) : "", dayStartEquity: plain(entry?.dayStartEquity ?? null), highestEquityToday: plain(entry?.highestEquityToday ?? null), highestEquity: plain(entry?.highestEquity ?? null) });
    setProblem(null);
    setNote(null);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setProblem(null);
    requestAnimationFrame(() => opener.current?.focus());
  };
  const focusField = (field?: keyof OpenInput) => requestAnimationFrame(() => document.getElementById(`${formId}-${field ?? "pnl"}`)?.focus());

  const submit = () => {
    const checked = parseOpenInput(values, asks);
    if (!checked.ok) {
      setProblem({ field: checked.field, message: checked.message });
      focusField(checked.field);
      return;
    }
    if (!actions) {
      setNote("Sample: nothing is kept in the lab.");
      close();
      return;
    }
    start(async () => {
      const res = await callAction(() => actions.save(accountId, values));
      if (!res.ok) {
        setProblem({ field: res.field as keyof OpenInput | undefined, message: res.message });
        focusField(res.field as keyof OpenInput | undefined);
        return;
      }
      close();
      router.refresh();
    });
  };

  const forget = () => {
    if (!actions) return;
    start(async () => {
      const res = await callAction(() => actions.clear(accountId));
      if (!res.ok) setNote(res.message);
      else router.refresh();
    });
  };

  if (open) {
    const fields: (keyof OpenInput)[] = ["pnl", ...asks];
    return (
      <form
        aria-label={`Open P&L on ${accountName}`}
        className="flex max-w-md flex-col gap-3 rounded-md border border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
        }}
      >
        {fields.map((f, i) => {
          const meta = f === "pnl" ? { label: "Open P&L now", hint: "Your open positions' floating P&L; − for a loss." } : FIELDS[f];
          const bad = problem?.field === f || (!problem?.field && problem && f === "pnl");
          return (
            <div key={f} className="flex flex-col gap-1">
              <label htmlFor={`${formId}-${f}`} className="type-label text-foreground">
                {meta.label} ({CURRENCY_SYMBOL[currency]})
              </label>
              <Input
                ref={i === 0 ? first : undefined}
                id={`${formId}-${f}`}
                inputMode="decimal"
                autoComplete="off"
                placeholder={f === "pnl" ? "−250" : "100,000"}
                value={values[f] ?? ""}
                aria-invalid={bad || undefined}
                aria-describedby={`${formId}-${f}-hint${bad ? ` ${formId}-problem` : ""}`}
                className="max-w-48 tabular-nums"
                onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))}
              />
              <span id={`${formId}-${f}-hint`} className="type-label text-muted-foreground">
                {meta.hint}
              </span>
            </div>
          );
        })}
        {problem ? (
          <p id={`${formId}-problem`} role="alert" className="type-label text-warn">
            {problem.message}
          </p>
        ) : null}
        <p className="type-label text-muted-foreground">Kept in this browser until the firm&apos;s next daily reset.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save open P&L"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  const age = entry && minute !== null ? Math.max(0, minute - Math.floor(Date.parse(entry.at) / 60_000)) : null;
  const time = entry ? new Date(entry.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone }) : null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      {entry ? (
        <span className="type-label tabular-nums text-muted-foreground">
          From open P&amp;L {money(entry.pnl)} typed at {time}
          {age !== null && age >= OPEN_STALE_MINUTES ? <span className="text-warn ml-1 inline-flex items-center gap-1">{age} min ago: update it</span> : null}
        </span>
      ) : null}
      {entry ? (
        <button
          ref={opener}
          type="button"
          onClick={begin}
          className="type-label rounded-sm px-1 py-1 font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Change
        </button>
      ) : (
        <Button ref={opener} type="button" variant="outline" size="sm" onClick={begin}>
          Enter open P&amp;L
        </Button>
      )}
      {entry && actions ? (
        <button
          type="button"
          onClick={forget}
          disabled={pending}
          className="type-label rounded-sm px-1 py-1 text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          Clear
        </button>
      ) : null}
      {note ? (
        <span role="status" className="type-label text-muted-foreground">
          {note}
        </span>
      ) : null}
    </div>
  );
}
