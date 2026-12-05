"use client";

import type { StopRejection } from "@chartemis/core";
import { ArrowLeft, CircleAlert, Plus, Trash2, Upload } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { NoStopFlag } from "@/components/flags";
import { resultOf } from "@/components/result-badge";
import { FixtureTagChip as TagChip } from "@/lab/fixture-tag-chip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatR, formatRatio } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, useViewMode } from "@/lib/view-mode";
import { deriveTradeForm, sessionFor, type EntryContext, type Fill, type Option, type TradeForm } from "./entry-context";

/** Why a typed stop gives no R, in words on the page (not only in a tooltip). */
const STOP_WORDS: Record<StopRejection, string> = {
  "no-stop": "No stop entered",
  "stop-equals-entry": "Stop equals the entry price",
  "stop-on-profit-side": "Stop is on the profit side of entry",
};
const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;

/** A labelled field; "required" is a quiet cue, not a warning colour (ochre is kept for invalid input). */
function Field({ id, label, required, children, hint }: { id: string; label: string; required?: boolean; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="type-label text-muted-foreground">
        {label}
        {required ? <span className="ml-1">· required</span> : null}
      </label>
      {children}
      {hint ? <span className="type-label text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

function Pick<T extends string>({
  id,
  value,
  items,
  onChange,
  placeholder,
  disabled,
  required,
  label,
  labels,
}: {
  id?: string;
  value: T | null;
  items: readonly T[];
  onChange: (v: T) => void;
  placeholder: string;
  disabled?: boolean;
  required?: boolean;
  label?: string;
  /** Shown text per value, when it isn't the value itself (an id). */
  labels?: Readonly<Record<string, string>>;
}) {
  const text = (i: T) => labels?.[i] ?? i;
  return (
    <Select items={items.map((i) => ({ value: i, label: text(i) }))} value={value} onValueChange={(v) => v && onChange(v as T)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label} aria-required={required || undefined} className="h-9 w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i} value={i}>
            {text(i)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A typed number, or null when empty (half-typed values are kept out by the form model). */
const num = (v: string) => (v.trim() === "" ? null : Number(v));
const priceInput = "h-9 font-mono tabular-nums";
type Row = Fill & { readonly key: number };

/**
 * Add trade (design-direction §2.5, `222a3bbd`): the executions table, plus Chartemis's stop,
 * target, model, setup, "Missed trade" and a live preview from core (Ikram, 19 Nov 2026).
 * Required: pair, an entry and an exit fill, a stop (or "No stop") and the model.
 */
/** What a save returns: the saved trade's page, or why it wasn't saved. */
export type SaveTradeResult = { readonly ok: true; readonly href: string } | { readonly ok: false; readonly message: string };

const ids = (options: readonly Option[]) => options.map((o) => o.id);
const labelsOf = (options: readonly Option[]) => Object.fromEntries(options.map((o) => [o.id, o.label]));

export function AddTrade({
  initial,
  context,
  note,
  onSave,
}: {
  initial: TradeForm;
  context: EntryContext;
  /** The line under "Trade details" (times, markets). */
  note: string;
  /** Saves the form (the app); without it the lab says nothing is saved. */
  onSave?: (form: TradeForm) => Promise<SaveTradeResult>;
}) {
  const id = useId();
  const mode = useViewMode((s) => s.mode);
  const nextKey = useRef(initial.fills.length);
  const [rows, setRows] = useState<Row[]>(initial.fills.map((f, i) => ({ ...f, key: i })));
  const [form, setForm] = useState<Omit<TradeForm, "fills">>(initial);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const full: TradeForm = { ...form, fills: rows };
  const d = deriveTradeForm(full, context);
  const backtest = !!context.accounts.find((a) => a.id === form.accountId)?.backtest;
  const accountSessions = (context.sessions ?? []).filter((x) => x.accountId === form.accountId);
  const session = sessionFor(form, context);

  useEffect(() => {
    if (focusKey !== null) document.getElementById(`${id}-fill-${focusKey}-time`)?.focus();
  }, [focusKey, id]);

  const set = (patch: Partial<TradeForm>) => {
    setSaved(false);
    setError(null);
    setForm((f) => ({ ...f, ...patch }));
  };
  const setFill = (key: number, patch: Partial<Fill>) => {
    setSaved(false);
    setError(null);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const addFill = () => {
    const key = nextKey.current++;
    setRows((rs) => [...rs, { time: "", side: rs[0]?.side === "Buy" ? "Sell" : "Buy", price: null, lots: null, commission: 0, fee: 0, swap: 0, key }]);
    setFocusKey(key);
  };
  /**
   * The session's costs per lot on the exit fills (lots × cost, round turn), entry fills at 0, as
   * quick entry books them; the fields stay editable.
   */
  const applySessionCosts = (cost: number) => {
    setSaved(false);
    setError(null);
    setRows((rs) => rs.map((r) => ({ ...r, commission: r.side !== rs[0]?.side && r.lots !== null ? Math.round(r.lots * cost * 100) / 100 : 0 })));
  };
  const removeFill = (key: number) => {
    setRows((rs) => rs.filter((r) => r.key !== key));
    addRef.current?.focus();
  };
  const money = (v: number) => (mode === "privacy" ? MASK : formatUsd(v, { signed: false }));
  const signed = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "");
  const stopInvalid = !form.noStop && d.stopCheck !== null && !d.stopCheck.ok && d.stopCheck.reason !== "no-stop";
  const hidden = mode === "privacy" ? "password" : "text";
  const save = async () => {
    if (!onSave) return setSaved(true);
    setSaving(true);
    setError(null);
    try {
      const result = await onSave(full);
      if (result.ok) return window.location.assign(result.href);
      setError(result.message);
    } catch {
      // A network failure or a server error: the same trade id makes a retry safe.
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Link href={context.backHref as Route} className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> Back
      </Link>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby={`${id}-details`} className="card-surface flex flex-col gap-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={`${id}-details`} className="type-card-title">
                Trade details
              </h2>
              <p className="type-label text-muted-foreground">{note}</p>
            </div>
            <Link href={(session && context.importHref === "/import" ? `/import?session=${session.id}` : context.importHref) as Route} className={buttonVariants({ variant: "secondary" })}>
              <Upload aria-hidden strokeWidth={1.5} /> Upload CSV
            </Link>
          </div>

          {context.accounts.length ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field id={`${id}-account`} label="Account" required>
                <Pick id={`${id}-account`} value={form.accountId ?? null} items={ids(context.accounts)} labels={labelsOf(context.accounts)} onChange={(accountId) => {
                  const toBacktest = !!context.accounts.find((a) => a.id === accountId)?.backtest;
                  // A session set the model: it goes with the session. A backtest trade is never a missed one.
                  set({ accountId, backtestSessionId: null, ...(session ? { model: null, setup: null } : {}), ...(toBacktest ? { missed: false } : {}) });
                }} placeholder="Choose account" required />
              </Field>
              {backtest ? (
                accountSessions.length ? (
                  <Field id={`${id}-session`} label="Session" required hint={session?.costLabel ? `Its costs: ${session.costLabel}, round turn.` : "A backtest trade belongs to a session."}>
                    <Pick
                      id={`${id}-session`}
                      value={session?.id ?? null}
                      items={ids(accountSessions)}
                      labels={labelsOf(accountSessions)}
                      onChange={(backtestSessionId) => {
                        const s = accountSessions.find((x) => x.id === backtestSessionId);
                        // The pair follows the session unless you picked another one yourself.
                        const followPair = !form.pair || form.pair === session?.pair;
                        set({ backtestSessionId, model: s?.modelId ?? null, setup: null, ...(s?.pair && followPair ? { pair: s.pair } : {}) });
                      }}
                      placeholder="Choose session"
                      required
                    />
                  </Field>
                ) : (
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <span className="type-label text-muted-foreground">Session · required</span>
                    <p className="type-label text-muted-foreground">
                      This is a backtest account: its trades belong to a session, and it has none open.{" "}
                      {context.newSessionHref ? (
                        <Link href={context.newSessionHref as Route} className="text-foreground underline underline-offset-2">
                          Start a session
                        </Link>
                      ) : null}
                    </p>
                  </div>
                )
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field id={`${id}-pair`} label="Pair" required>
              <Pick id={`${id}-pair`} value={form.pair} items={ids(context.instruments)} labels={labelsOf(context.instruments)} onChange={(pair) => set({ pair })} placeholder="Choose pair" required />
            </Field>
            <Field id={`${id}-model`} label="Model" required={!(context.allowDiscretionary && form.discretionary)} hint={backtest ? "The session's model." : context.allowDiscretionary && form.discretionary ? "Optional for a discretionary trade." : undefined}>
              <Pick id={`${id}-model`} value={form.model} items={ids(context.models)} labels={labelsOf(context.models)} onChange={(model) => set({ model, setup: null })} placeholder={backtest ? "Set by the session" : "Choose model"} required={!(context.allowDiscretionary && form.discretionary)} disabled={backtest} />
            </Field>
            <Field id={`${id}-setup`} label="Setup" hint="Optional now; can be added on review.">
              <Pick id={`${id}-setup`} value={form.setup} items={d.setups} onChange={(setup) => set({ setup })} placeholder={form.model ? "Choose setup" : "Choose a model first"} disabled={!form.model} />
            </Field>
          </div>

          {context.allowDiscretionary ? (
            <label className="flex items-center gap-3 self-start">
              <Switch checked={form.discretionary ?? false} onCheckedChange={(discretionary) => set({ discretionary })} aria-describedby={`${id}-discretionary`} />
              <span className="text-sm">Discretionary</span>
              <span id={`${id}-discretionary`} className="type-label text-muted-foreground">
                Partly outside your model&rsquo;s rules; graded against it, never a rule break.
              </span>
            </label>
          ) : null}

          {backtest ? null : (
          <label className="flex items-center gap-3 self-start">
            <Switch checked={form.missed} onCheckedChange={(missed) => set({ missed })} aria-describedby={`${id}-missed`} />
            <span className="text-sm">Missed trade</span>
            <span id={`${id}-missed`} className="type-label text-muted-foreground">
              Not taken; kept out of reports by default.
            </span>
          </label>
          )}

          {form.missed ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field id={`${id}-ptime`} label={context.allowDiscretionary ? "Planned time" : "Planned time (UK)"} required>
                <Input id={`${id}-ptime`} type="datetime-local" aria-required className="h-9" value={form.planned.time} onChange={(e) => set({ planned: { ...form.planned, time: e.target.value } })} />
              </Field>
              <Field id={`${id}-pside`} label="Side" required>
                <Pick id={`${id}-pside`} value={form.planned.side} items={["Buy", "Sell"] as const} onChange={(side) => set({ planned: { ...form.planned, side } })} placeholder="Side" required />
              </Field>
              <Field id={`${id}-pentry`} label="Planned entry" required>
                <Input id={`${id}-pentry`} aria-required inputMode="decimal" className={priceInput} value={form.planned.entry ?? ""} onChange={(e) => set({ planned: { ...form.planned, entry: num(e.target.value) } })} />
              </Field>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="overflow-x-auto">
                <Table className="text-[13px]">
                  <caption className="sr-only">Executions: at least one entry and one exit fill are required</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="type-micro text-muted-foreground">{context.allowDiscretionary ? "Date & time" : "Date & time (UK)"}</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Side</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Price</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Lots</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Commission $</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Fee $</TableHead>
                      <TableHead className="type-micro text-muted-foreground">
                        {/* The sign rule is a data-entry rule, so it stays visible (ux-review, V1.1 P0-5). */}
                        Swap $ <span className="font-normal">(+ charge, − credit)</span>
                      </TableHead>
                      <TableHead className="sr-only">Remove</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((f, i) => (
                      <TableRow key={f.key}>
                        <TableCell className="min-w-48">
                          <Input id={`${id}-fill-${f.key}-time`} type="datetime-local" step={1} aria-label={`Fill ${i + 1} time`} aria-required className="h-9" value={f.time} onChange={(e) => setFill(f.key, { time: e.target.value })} />
                        </TableCell>
                        <TableCell className="min-w-20">
                          <Pick label={`Fill ${i + 1} side`} value={f.side} items={["Buy", "Sell"] as const} onChange={(side) => setFill(f.key, { side })} placeholder="Side" />
                        </TableCell>
                        <TableCell className="min-w-24">
                          <Input aria-label={`Fill ${i + 1} price`} aria-required inputMode="decimal" className={priceInput} value={f.price ?? ""} onChange={(e) => setFill(f.key, { price: num(e.target.value) })} />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input aria-label={`Fill ${i + 1} lots`} aria-required inputMode="decimal" type={hidden} className={priceInput} value={f.lots ?? ""} onChange={(e) => setFill(f.key, { lots: num(e.target.value) })} />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input aria-label={`Fill ${i + 1} commission`} inputMode="decimal" type={hidden} className="h-9 tabular-nums" value={f.commission} onChange={(e) => setFill(f.key, { commission: num(e.target.value) ?? 0 })} />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input aria-label={`Fill ${i + 1} fee`} inputMode="decimal" type={hidden} className="h-9 tabular-nums" value={f.fee} onChange={(e) => setFill(f.key, { fee: num(e.target.value) ?? 0 })} />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input
                            aria-label={`Fill ${i + 1} swap (a charge positive, a credit negative)`}
                            title="A charge positive, a credit negative"
                            inputMode="decimal"
                            type={hidden}
                            className="h-9 tabular-nums"
                            value={f.swap ?? 0}
                            onChange={(e) => setFill(f.key, { swap: num(e.target.value) ?? 0 })}
                          />
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove fill ${i + 1}`} disabled={rows.length <= 2} onClick={() => removeFill(f.key)}>
                            <Trash2 aria-hidden strokeWidth={1.5} />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <Button ref={addRef} variant="ghost" size="sm" className="self-start" onClick={addFill}>
                <Plus aria-hidden strokeWidth={1.5} /> Add execution
              </Button>
              {session?.costPerLot ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => applySessionCosts(session.costPerLot ?? 0)} disabled={!rows.some((r) => r.lots !== null)}>
                    Apply session costs
                  </Button>
                  <span className="type-label text-muted-foreground">{`${session.costLabel ?? ""}, round turn, as commission on the exit fills. Type the lots first.`}</span>
                </div>
              ) : null}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field
              id={`${id}-stop`}
              label="Stop loss"
              required={!form.noStop}
              hint={
                stopInvalid && d.stopCheck && !d.stopCheck.ok ? (
                  <span id={`${id}-stop-error`} className="inline-flex items-center gap-1 text-ochre">
                    <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> {STOP_WORDS[d.stopCheck.reason]}
                  </span>
                ) : undefined
              }
            >
              <Input
                id={`${id}-stop`}
                inputMode="decimal"
                aria-required={!form.noStop || undefined}
                aria-invalid={stopInvalid || undefined}
                aria-describedby={stopInvalid ? `${id}-stop-error` : undefined}
                className={priceInput}
                value={form.noStop ? "" : (form.stop ?? "")}
                onChange={(e) => set({ stop: num(e.target.value) })}
                disabled={form.noStop}
              />
            </Field>
            <Field id={`${id}-target`} label="Target">
              <Input id={`${id}-target`} inputMode="decimal" className={priceInput} value={form.target ?? ""} onChange={(e) => set({ target: num(e.target.value) })} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span aria-hidden className="type-label invisible">
                No stop
              </span>
              <label className="flex h-9 items-center gap-2.5 text-sm">
                <Checkbox checked={form.noStop} onCheckedChange={(noStop) => set({ noStop: Boolean(noStop) })} aria-describedby={`${id}-nostop-hint`} />
                No stop
              </label>
              <span id={`${id}-nostop-hint`} className="type-label text-muted-foreground">
                Saves with the No stop flag
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            {saved ? (
              <p role="status" className="type-label text-muted-foreground">
                Lab only: nothing is saved.
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="type-label inline-flex items-center gap-1 text-ochre">
                <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> {error}
              </p>
            ) : null}
            <Link href={context.backHref as Route} className={buttonVariants({ variant: "secondary" })}>
              Cancel
            </Link>
            <Button disabled={d.missing.length > 0 || saving} onClick={save} aria-describedby={d.missing.length ? `${id}-missing` : undefined}>
              {saving ? "Saving…" : "Save trade"}
            </Button>
          </div>
          {d.missing.length ? (
            <div id={`${id}-missing`} className="flex items-start gap-2 self-end text-right">
              <p className="type-label text-muted-foreground">Still needed: {d.missing.join(" · ")}</p>
            </div>
          ) : null}
        </section>

        <section aria-labelledby={`${id}-preview`} className="card-surface flex flex-col gap-4 p-5 xl:sticky xl:top-4">
          <h2 id={`${id}-preview`} className="type-card-title">
            Preview
          </h2>
          {form.missed ? (
            <p className="type-label text-muted-foreground">
              A missed trade has no fills, so no result. Planned {d.plannedR === null ? "R needs entry, stop and target" : `${formatRatio(d.plannedR)}R`}.
            </p>
          ) : d.pipValueNeeded ? (
            <p className="type-label inline-flex items-start gap-1 text-ochre">
              <CircleAlert aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0" />
              This pair&rsquo;s pip value is in {d.pipValueNeeded.instrumentCurrency}, and the account is in {d.pipValueNeeded.currency}. Add a pip value in {d.pipValueNeeded.currency} to work out the result.
            </p>
          ) : d.r === null ? (
            <p className="type-label text-muted-foreground">
              {d.lotsMatch ? "Enter the pair and an entry and exit fill to see the result." : "Exit lots must equal entry lots to see the result."}
            </p>
          ) : (
            <div aria-live="polite" className="flex flex-col gap-3">
              {d.r.kind === "ok" && mode !== "currency" && mode !== "pips" ? (
                <p className={cn("type-kpi tabular-nums", TONE[resultOf(d.r.r)])}>{formatR(d.r.r)}</p>
              ) : mode === "pips" && d.grossPips !== null ? (
                <p className={cn("type-kpi font-mono tabular-nums", signed(d.grossPips))}>
                  {d.grossPips > 0 ? "+" : d.grossPips < 0 ? "−" : ""}
                  {Math.abs(d.grossPips).toFixed(1)} <span className="type-label text-muted-foreground">gross pips</span>
                </p>
              ) : d.net !== null ? (
                <p className={cn("type-kpi tabular-nums", mode !== "privacy" && signed(d.net))}>{mode === "privacy" ? MASK : formatUsd(d.net)}</p>
              ) : null}
              {d.r.kind !== "ok" ? (
                <div className="flex flex-col items-start gap-1">
                  <NoStopFlag reason={d.r.kind === "invalid-stop" ? d.r.reason : "no-stop"} />
                  <p className="type-label text-muted-foreground">{STOP_WORDS[d.r.kind === "invalid-stop" ? d.r.reason : "no-stop"]}, so there is no R.</p>
                </div>
              ) : null}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                <dt className="text-muted-foreground">Risk</dt>
                <dd className="text-right tabular-nums">{d.r.kind === "ok" ? money(d.r.risk) : d.r.kind === "no-stop" ? "No stop, no risk" : "Stop unusable, no risk"}</dd>
                <dt className="text-muted-foreground">Planned</dt>
                <dd className="text-right tabular-nums">{d.plannedR === null ? "—" : `${formatRatio(d.plannedR)}R`}</dd>
                <dt className="text-muted-foreground">Gross pips</dt>
                <dd className={cn("text-right font-mono tabular-nums", d.grossPips !== null && signed(d.grossPips))}>
                  {d.grossPips === null ? "—" : `${d.grossPips > 0 ? "+" : d.grossPips < 0 ? "−" : ""}${Math.abs(d.grossPips).toFixed(1)}`}
                </dd>
                <dt className="text-muted-foreground">Net after costs</dt>
                <dd className={cn("text-right tabular-nums", mode !== "privacy" && d.net !== null && signed(d.net))}>{d.net === null ? "—" : mode === "privacy" ? MASK : formatUsd(d.net)}</dd>
                <dt className="text-muted-foreground">Commission and fees</dt>
                <dd className="text-right tabular-nums text-muted-foreground">{mode === "privacy" ? MASK : d.commission + d.fees > 0 ? `−${formatUsd(d.commission + d.fees, { signed: false })}` : formatUsd(0, { signed: false })}</dd>
                {d.swap !== 0 ? (
                  <>
                    <dt className="text-muted-foreground">Swap</dt>
                    <dd className="text-right tabular-nums text-muted-foreground">{mode === "privacy" ? MASK : d.swap > 0 ? `−${formatUsd(d.swap, { signed: false })}` : `+${formatUsd(-d.swap, { signed: false })}`}</dd>
                  </>
                ) : null}
                <dt className="text-muted-foreground">Lots</dt>
                <dd className="text-right font-mono tabular-nums">{mode === "privacy" ? MASK : formatRatio(d.lots)}</dd>
              </dl>
            </div>
          )}
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <p className="type-label text-muted-foreground">{form.missed ? "From the planned time" : "From the first fill’s time"}</p>
            <div className="flex flex-wrap gap-2">
              {d.window ? (
                <TagChip category="executionWindow" value={d.window} />
              ) : (
                <span className="type-label text-muted-foreground">{(form.missed ? form.planned.time : rows.some((f) => f.time)) ? "Outside the execution windows" : "Needs a time"}</span>
              )}
              {d.session ? <TagChip category="session" value={d.session} /> : null}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
