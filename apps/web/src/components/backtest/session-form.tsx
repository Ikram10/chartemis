"use client";

import { sessionProblems, sessionRiskWarning, SESSION_PROBLEMS } from "@chartemis/core";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { SessionResult } from "@/lib/backtest/actions";
import { readNumber, sessionPayloadOf, type SessionFormValues } from "@/lib/backtest/input";
import { cn } from "@/lib/utils";

/**
 * New session, and Edit (Phase 6B): model, backtest account, name, the market range replayed, the day
 * you studied, risk %, cost per lot, a default symbol and a sample goal. Each problem shows on its
 * field (core `sessionProblems`, 0027's words) once Save is pressed, and Save moves focus to the
 * first. A risk % above your Risk per trade warns and still saves (Q187). Once a session has trades
 * its model and account are locked (guardrails 3, 4).
 */

type Key = keyof SessionFormValues;
const FIELD_OF: Record<string, Key> = {
  [SESSION_PROBLEMS.name]: "name",
  [SESSION_PROBLEMS.account]: "accountId",
  [SESSION_PROBLEMS.model]: "modelId",
  [SESSION_PROBLEMS.date]: "rangeFrom",
  [SESSION_PROBLEMS.range]: "rangeTo",
  [SESSION_PROBLEMS.symbol]: "symbol",
  [SESSION_PROBLEMS.risk]: "riskPct",
  [SESSION_PROBLEMS.cost]: "commissionPerLot",
  [SESSION_PROBLEMS.target]: "targetTrades",
};
const NONE = "__none";
const REQUIRED = new Set<Key>(["modelId", "accountId", "name", "rangeFrom", "rangeTo", "studiedOn"]);
/** A blank date says what is missing; the range message is for a real bad date. */
const BLANK_DATE = { rangeFrom: "Enter the first market day.", rangeTo: "Enter the last market day.", studiedOn: "Enter the day you replay it." } as const;
const ORDER: readonly Key[] = ["modelId", "accountId", "name", "rangeFrom", "rangeTo", "studiedOn", "riskPct", "commissionPerLot", "symbol", "targetTrades"];

export interface SessionFormProps {
  readonly mode: "new" | "edit";
  readonly id: string;
  readonly rev: number;
  readonly initial: SessionFormValues;
  readonly accounts: readonly { readonly id: string; readonly name: string }[];
  readonly models: readonly { readonly id: string; readonly name: string }[];
  /** Model and account can't change: the session has trades. */
  readonly locked: boolean;
  readonly yourRiskPct: number | null;
  /** Your instruments, offered as the default symbol (stored by symbol). */
  readonly instruments: readonly { readonly symbol: string; readonly label: string }[];
  readonly cancelHref: string;
  /** Saves (the app's server action; the lab's pretends). */
  readonly save: (form: unknown, id: unknown, rev: unknown, auto?: unknown) => Promise<SessionResult>;
  /** Where a saved session opens: `${doneBase}/${id}`. */
  readonly doneBase: string;
  /**
   * You have no active backtest account (Q195): the account picker is replaced by the one Save makes
   * ("Backtest · 100,000 USD"), and the account isn't asked for.
   */
  readonly autoAccount?: { readonly label: string; readonly currency: string } | null;
}

export function SessionForm({ mode, id, rev, initial, accounts, models, locked, yourRiskPct, instruments, cancelHref, save, doneBase, autoAccount = null }: SessionFormProps) {
  const router = useRouter();
  const uid = useId();
  const [v, setV] = useState<SessionFormValues>(initial);
  const [tried, setTried] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const refs = useRef<Partial<Record<Key, HTMLElement | null>>>({});

  const problems = new Map<Key, string>();
  for (const p of sessionProblems(sessionPayloadOf(v))) {
    const k = FIELD_OF[p];
    if (!k) continue;
    // The account Save makes (Q195) isn't chosen here.
    if (k === "accountId" && autoAccount) continue;
    // A bad date is named on the field that holds it.
    if (p === SESSION_PROBLEMS.date) {
      for (const d of ["rangeFrom", "rangeTo", "studiedOn"] as const) {
        if (!v[d].trim()) problems.set(d, BLANK_DATE[d]);
        else if (!/^\d{4}-\d{2}-\d{2}$/.test(v[d].trim()) || Number.isNaN(Date.parse(v[d].trim()))) problems.set(d, p);
      }
      if (![...problems.keys()].some((x) => x === "rangeFrom" || x === "rangeTo" || x === "studiedOn")) problems.set("rangeFrom", p);
    } else problems.set(k, p);
  }
  const risk = readNumber(v.riskPct);
  const warning = risk !== null && Number.isFinite(risk) ? sessionRiskWarning(risk, yourRiskPct) : null;
  const set = (k: Key) => (value: string) => {
    setV((x) => ({ ...x, [k]: value }));
    setMessage(null);
  };
  const shown = (k: Key) => (tried ? problems.get(k) : undefined);
  const fid = (k: Key) => `${uid}-${k}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    const first = ORDER.find((k) => problems.has(k));
    if (first) {
      refs.current[first]?.focus();
      return;
    }
    start(async () => {
      const res = autoAccount ? await save(v, id, rev, true) : await save(v, id, rev);
      if (res.ok) router.push(`${doneBase}/${res.id}` as Route);
      else setMessage(res.message);
    });
  };

  const field = (k: Key, label: string, input: React.ReactNode, hint?: string) => {
    const problem = shown(k);
    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid(k)} className="type-label font-medium">
          {label}
          {REQUIRED.has(k) ? <span className="font-normal text-muted-foreground"> · required</span> : null}
        </label>
        {input}
        {problem ? (
          <p id={`${fid(k)}-problem`} className="type-label text-ochre">
            {problem}
          </p>
        ) : hint ? (
          <p id={`${fid(k)}-hint`} className="type-label text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    );
  };
  const describedBy = (k: Key, hint?: boolean) => (shown(k) ? `${fid(k)}-problem` : hint ? `${fid(k)}-hint` : undefined);
  const text = (k: Key, opts: { type?: string; placeholder?: string; inputMode?: "decimal" | "numeric"; hint?: boolean; autoFocus?: boolean } = {}) => (
    <Input
      id={fid(k)}
      ref={(el) => {
        refs.current[k] = el;
      }}
      type={opts.type ?? "text"}
      inputMode={opts.inputMode}
      placeholder={opts.placeholder}
      value={v[k]}
      onChange={(e) => set(k)(e.target.value)}
      aria-invalid={shown(k) ? true : undefined}
      aria-describedby={describedBy(k, opts.hint)}
      autoFocus={opts.autoFocus}
    />
  );
  const select = (k: "modelId" | "accountId", items: readonly { id: string; name: string }[], placeholder: string) => (
    <Select items={items.map((i) => ({ value: i.id, label: i.name }))} value={v[k] || undefined} onValueChange={(x) => set(k)(typeof x === "string" ? x : "")} disabled={locked}>
      <SelectTrigger
        id={fid(k)}
        ref={(el) => {
          refs.current[k] = el;
        }}
        aria-invalid={shown(k) ? true : undefined}
        aria-describedby={describedBy(k, locked)}
        className="w-full"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.id} value={i.id}>
            {i.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  // A saved symbol that is no longer one of your instruments stays offered, so editing never drops it.
  const symbols = v.symbol && !instruments.some((i) => i.symbol === v.symbol) ? [...instruments, { symbol: v.symbol, label: v.symbol }] : instruments;
  const lockHint = locked ? "Locked: this session has trades." : undefined;

  return (
    <form onSubmit={submit} noValidate className="card-surface flex w-full max-w-[720px] flex-col gap-6 p-6" aria-busy={pending || undefined}>
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="type-card-title mb-3">What you test</legend>
        {field("modelId", "Model", select("modelId", models, "Choose a model"), lockHint)}
        {autoAccount ? (
          // Not a control: shown as text, with no "required" (ui-reviewer).
          <dl className="flex flex-col gap-1.5">
            <dt className="type-label font-medium">Backtest account</dt>
            <dd className="type-body inline-flex h-9 items-center">{autoAccount.label}</dd>
            <dd className="type-label text-muted-foreground">{`Made for you when you save, so backtest trades stay out of your live figures. You can rename it or change its balance later in Settings → Accounts; its currency, ${autoAccount.currency}, is set now.`}</dd>
          </dl>
        ) : null}
        {autoAccount
          ? null
          : field("accountId", "Backtest account", select("accountId", accounts, "Choose a backtest account"), lockHint)}
        <div className="sm:col-span-2">{field("name", "Session name", text("name", { placeholder: "e.g. SLQ London · Jan 2026", autoFocus: mode === "new" && !locked }))}</div>
      </fieldset>
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <legend className="type-card-title mb-3">Dates</legend>
        {field("rangeFrom", "Market from", text("rangeFrom", { type: "date" }))}
        {field("rangeTo", "Market to", text("rangeTo", { type: "date" }))}
        {field("studiedOn", "Studied on", text("studiedOn", { type: "date", hint: true }), "The day you replay it.")}
      </fieldset>
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="type-card-title mb-1">Sizing and costs</legend>
        <p className="type-label text-muted-foreground sm:col-span-2">The session&apos;s risk % is checked when you grade its trades, and Add trade books its costs per lot on the exit fills when you apply them.</p>
        {field("riskPct", "Risk per trade (%)", text("riskPct", { inputMode: "decimal", placeholder: "e.g. 1", hint: true }), "Blank: 1 unit a trade (or the instrument's smallest size).")}
        {field("commissionPerLot", `Cost per unit (${autoAccount?.currency ?? "account currency"})`, text("commissionPerLot", { inputMode: "decimal", placeholder: "Instrument's own", hint: true }), "Round turn, for every trade in this session. Leave blank to use each instrument's own costs.")}
        {warning ? (
          <p className="type-label text-ochre sm:col-span-2" role="status">
            {warning}
          </p>
        ) : null}
      </fieldset>
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="type-card-title mb-3">Optional</legend>
        {field(
          "symbol",
          "Default pair",
          <Select
            items={[{ value: NONE, label: "None" }, ...symbols.map((i) => ({ value: i.symbol, label: i.label }))]}
            value={v.symbol || NONE}
            onValueChange={(x) => set("symbol")(typeof x === "string" && x !== NONE ? x : "")}
          >
            <SelectTrigger id={fid("symbol")} ref={(el) => { refs.current.symbol = el; }} aria-describedby={describedBy("symbol", true)} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>None</SelectItem>
              {symbols.map((i) => (
                <SelectItem key={i.symbol} value={i.symbol}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
          "Add trade starts on it.",
        )}
        {field("targetTrades", "Sample goal (trades)", text("targetTrades", { inputMode: "numeric", placeholder: "e.g. 100", hint: true }), "Rule-following graded trades.")}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : mode === "new" ? "Create session" : "Save changes"}
        </Button>
        <Link href={cancelHref as Route} className={buttonVariants({ variant: "ghost" })}>
          Cancel
        </Link>
        <p className={cn("type-label", message ? "text-ochre" : "sr-only")} role="status">
          {message ?? ""}
        </p>
      </div>
    </form>
  );
}
