"use client";

import { ratesNeeded, readRate, sessionProblems, sessionRiskWarning, SESSION_PROBLEMS } from "@chartemis/core";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { SessionResult } from "@/lib/backtest/actions";
import { readNumber, sessionPayloadOf, type SessionFormValues } from "@/lib/backtest/input";
import { cn } from "@/lib/utils";

/** Zones charts commonly show (V1.2 P1). TradingView's default is UTC. */
const CHART_ZONES: readonly { readonly zone: string; readonly label: string }[] = [
  { zone: "UTC", label: "UTC" },
  { zone: "Europe/London", label: "London" },
  { zone: "Europe/Berlin", label: "Frankfurt, Paris, Berlin" },
  { zone: "America/New_York", label: "New York" },
  { zone: "America/Chicago", label: "Chicago" },
  { zone: "Asia/Tokyo", label: "Tokyo" },
  { zone: "Asia/Hong_Kong", label: "Hong Kong" },
  { zone: "Asia/Singapore", label: "Singapore" },
  { zone: "Australia/Sydney", label: "Sydney" },
];

/**
 * New session, and Edit (Phase 6B): model, backtest account, name, the market range replayed, the day
 * you studied, risk %, cost per unit, a default symbol and a sample goal. Each problem shows on its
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
  [SESSION_PROBLEMS.rates]: "rates",
  [SESSION_PROBLEMS.ownCurrency]: "rates",
  [SESSION_PROBLEMS.chartZone]: "chartZone",
};
const NONE = "__none";
const REQUIRED = new Set<Key>(["modelId", "accountId", "name", "rangeFrom", "rangeTo", "studiedOn"]);
/** A blank date says what is missing; the range message is for a real bad date. */
const BLANK_DATE = { rangeFrom: "Enter the first market day.", rangeTo: "Enter the last market day.", studiedOn: "Enter the day you replay it." } as const;
const ORDER: readonly Key[] = ["modelId", "accountId", "name", "rangeFrom", "rangeTo", "studiedOn", "riskPct", "commissionPerLot", "rates", "symbol", "targetTrades", "chartZone"];

export interface SessionFormProps {
  readonly mode: "new" | "edit";
  readonly id: string;
  readonly rev: number;
  readonly initial: SessionFormValues;
  readonly accounts: readonly { readonly id: string; readonly name: string; readonly currency: string }[];
  readonly models: readonly { readonly id: string; readonly name: string }[];
  /** Model and account can't change: the session has trades. */
  readonly locked: boolean;
  readonly yourRiskPct: number | null;
  /** Your instruments, offered as the default symbol (stored by symbol); their value currencies ask for rates. */
  readonly instruments: readonly { readonly symbol: string; readonly label: string; readonly valueCurrency: string }[];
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
  /** Opened from the workbench's "Add a … rate" (V1.2 P0-4): focus starts on the first rate. */
  readonly focusRates?: boolean;
  /** Opened from the workbench's chart-zone link: focus starts on the chart time zone. */
  readonly focusZone?: boolean;
  /** Your time zone (Settings → Sessions & windows): the chart zone's default. */
  readonly yourZone: string;
}

export function SessionForm({ mode, id, rev, initial, accounts, models, locked, yourRiskPct, instruments, cancelHref, save, doneBase, autoAccount = null, focusRates = false, focusZone = false, yourZone }: SessionFormProps) {
  const router = useRouter();
  const uid = useId();
  const [v, setV] = useState<SessionFormValues>(initial);
  const [tried, setTried] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const refs = useRef<Partial<Record<Key, HTMLElement | null>>>({});

  // The account's currency, which every rate converts into (V1.2 P0-4).
  const currency = autoAccount?.currency ?? accounts.find((a) => a.id === v.accountId)?.currency ?? null;
  const problems = new Map<Key, string>();
  for (const p of sessionProblems(sessionPayloadOf(v), currency ?? undefined)) {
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
    } else if (p === SESSION_PROBLEMS.rates) {
      // Named on the currency that is wrong, in plain words (ux-review V1.2 PR 2).
      const bad = Object.entries(v.rates).find(([, x]) => {
        const n = readRate(x);
        return x.trim() !== "" && !(n > 0 && n <= 1_000_000 && /^\d*([.,]\d{0,6})?$/.test(x.trim()));
      });
      problems.set("rates", bad ? `Enter the ${bad[0]} rate as a number above 0, e.g. 0.79.` : p);
    } else problems.set(k, p);
  }
  const risk = readNumber(v.riskPct);
  const warning = risk !== null && Number.isFinite(risk) ? sessionRiskWarning(risk, yourRiskPct) : null;
  const set = (k: Key) => (value: string) => {
    // Choosing an account drops a rate keyed on its own currency (one carried over from the last session).
    const own = k === "accountId" ? accounts.find((a) => a.id === value)?.currency : undefined;
    setV((x) => ({ ...x, [k]: value, ...(own ? { rates: Object.fromEntries(Object.entries(x.rates).filter(([c]) => c !== own)) } : {}) }));
    setMessage(null);
    if (k === "accountId") setRatesRefused(null);
  };
  // A refusal from the server about the rates (V1.2 P2-b) is shown on the rates line, where a check here would be.
  const [ratesRefused, setRatesRefused] = useState<string | null>(null);
  const shown = (k: Key) => (k === "rates" && ratesRefused ? ratesRefused : tried ? problems.get(k) : undefined);
  // Focus the rates once the refusal has drawn: its input, or the problem line when the rates are locked.
  useEffect(() => {
    if (!ratesRefused) return;
    if (refs.current.rates) refs.current.rates.focus();
    else document.getElementById(`${uid}-rates-problem`)?.focus();
  }, [ratesRefused, uid]);
  const setRate = (c: string, value: string) => {
    setV((x) => ({ ...x, rates: { ...x.rates, [c]: value } }));
    setMessage(null);
    setRatesRefused(null);
  };
  // The currencies your instruments need a rate for, plus any the session already holds (so an edit
  // never drops one silently). None until the account is chosen.
  const rateCurrencies = currency
    ? [...new Set([...ratesNeeded(instruments.map((i) => ({ pipValue: { currency: i.valueCurrency } })), currency), ...Object.keys(v.rates).filter((k) => (v.rates[k] ?? "").trim() !== "")])].sort()
    : [];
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
      else if (res.message === SESSION_PROBLEMS.ratesLocked || res.message === SESSION_PROBLEMS.ownCurrency) {
        // Named on the rates, as a check here would be; focus moves there (or to the line, once locked).
        setRatesRefused(res.message);
        setMessage(null);
        // Focus moves once the problem has drawn (the effect below): in the locked case it isn't in the page yet.
      } else setMessage(res.message);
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
          <p id={`${fid(k)}-problem`} className="type-label text-warn">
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
  const text = (k: Exclude<Key, "rates">, opts: { type?: string; placeholder?: string; inputMode?: "decimal" | "numeric"; hint?: boolean; autoFocus?: boolean } = {}) => (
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
  const select = (k: "modelId" | "accountId", items: readonly { id: string; name: string; currency?: string }[], placeholder: string) => (
    <Select items={items.map((i) => ({ value: i.id, label: "currency" in i && i.currency ? `${i.name} · ${i.currency}` : i.name }))} value={v[k] || undefined} onValueChange={(x) => set(k)(typeof x === "string" ? x : "")} disabled={locked}>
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
  // Your own zone first; a saved zone not in the list stays offered, so editing never drops it.
  const zoneItems = [
    { value: NONE, label: `Your own (${yourZone})` },
    ...CHART_ZONES.filter((z) => z.zone !== yourZone).map((z) => ({ value: z.zone, label: z.label })),
    ...(v.chartZone && v.chartZone !== yourZone && !CHART_ZONES.some((z) => z.zone === v.chartZone) ? [{ value: v.chartZone, label: v.chartZone }] : []),
  ];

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
        {field(
          "chartZone",
          "Chart time zone",
          <Select
            items={zoneItems}
            value={v.chartZone || NONE}
            onValueChange={(x) => set("chartZone")(typeof x === "string" && x !== NONE ? x : "")}
          >
            <SelectTrigger
              id={fid("chartZone")}
              ref={(el) => {
                // Opened from the workbench's "Change the chart's time zone": focus lands here, once.
                if (el && focusZone && refs.current.chartZone === undefined) el.focus();
                refs.current.chartZone = el;
              }}
              aria-invalid={shown("chartZone") ? true : undefined}
              aria-describedby={describedBy("chartZone", true)}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {zoneItems.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>,
          "The zone your replay chart shows; the workbench reads its times in it. TradingView shows UTC unless you changed it. Sessions and windows still use your own zone.",
        )}
      </fieldset>
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="type-card-title mb-1">Sizing and costs</legend>
        <p className="type-label text-muted-foreground sm:col-span-2">The session&apos;s risk % is checked when you grade its trades, and Add trade books its cost per unit on the exit fills when you apply them.</p>
        {locked ? (
          // Q200 (Ikram, 9 Dec 2026): its trades were sized and costed on these, so they stay. Read as
          // text, as the locked rates are (0034 refuses a change).
          <div className="flex flex-col gap-2 sm:col-span-2">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <dt className="type-label font-medium">Risk per trade (%)</dt>
                <dd className="type-body inline-flex h-9 items-center tabular-nums">{v.riskPct ? `${v.riskPct}%` : "None · 1 unit a trade"}</dd>
              </div>
              <div className="flex flex-col gap-1.5">
                <dt className="type-label font-medium">{`Cost per unit (${currency ?? "account currency"})`}</dt>
                <dd className="type-body inline-flex h-9 items-center tabular-nums">{v.commissionPerLot ? v.commissionPerLot : "Each instrument's own"}</dd>
              </div>
            </dl>
            <p className="type-label text-muted-foreground">Locked: this session has trades, so its risk per trade and cost per unit stay as they were. To test other values, start a new session.</p>
          </div>
        ) : (
          <>
            {field("riskPct", "Risk per trade (%)", text("riskPct", { inputMode: "decimal", placeholder: "e.g. 1", hint: true }), "Blank: 1 unit a trade (or the instrument's smallest size).")}
            {field("commissionPerLot", `Cost per unit (${currency ?? "account currency"})`, text("commissionPerLot", { inputMode: "decimal", placeholder: "Instrument's own", hint: true }), "Round turn, for every trade in this session. Leave blank to use each instrument's own costs.")}
          </>
        )}
        {rateCurrencies.length ? (
          <fieldset className="flex flex-col gap-2 sm:col-span-2" aria-describedby={`${fid("rates")}-${shown("rates") ? "problem" : "hint"}`}>
            <legend className="type-label font-medium">{`Currency rates into ${currency}`}</legend>
            <div className="flex flex-wrap gap-4">
              {rateCurrencies.map((c, n) => (
                locked ? (
                  // Locked rates read as text, not a disabled input (contrast, ui-review V1.2 PR 2).
                  <p key={c} className="type-price">{`1 ${c} = ${v.rates[c] || "—"} ${currency}`}</p>
                ) : (
                <label key={c} className="flex items-center gap-2">
                  <span className="type-body whitespace-nowrap">{`1 ${c} =`}</span>
                  <Input
                    ref={
                      n === 0
                        ? (el) => {
                            // Opened from the workbench's "Add a … rate": focus lands here, once.
                            if (el && focusRates && refs.current.rates === undefined) el.focus();
                            refs.current.rates = el;
                          }
                        : undefined
                    }
                    className="w-28 font-mono"
                    inputMode="decimal"
                    value={v.rates[c] ?? ""}
                    onChange={(e) => setRate(c, e.target.value)}
                    aria-invalid={shown("rates") ? true : undefined}
                    aria-label={`Rate from ${c} into ${currency}`}
                  />
                  <span className="type-body">{currency}</span>
                </label>
                )
              ))}
            </div>
            {shown("rates") ? (
              <p id={`${fid("rates")}-problem`} tabIndex={-1} className="type-label text-warn outline-none">
                {shown("rates")}
              </p>
            ) : (
              <p id={`${fid("rates")}-hint`} className="type-label text-muted-foreground">
                {locked
                  ? "Locked: this session has trades, so its rates stay as they were."
                  : `For instruments valued in another currency than ${currency}: one fixed rate for the whole session. Blank: the workbench can't size or cost their trades, so it won't add them.`}
              </p>
            )}
          </fieldset>
        ) : null}
        {warning ? (
          <p className="type-label text-warn sm:col-span-2" role="status">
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
        <p className={cn("type-label", message ? "text-warn" : "sr-only")} role="status">
          {message ?? ""}
        </p>
      </div>
    </form>
  );
}
