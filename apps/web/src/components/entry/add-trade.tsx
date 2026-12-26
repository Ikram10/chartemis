"use client";

import { positionSize, type StopRejection } from "@chartemis/core";
import { ArrowLeft, CircleAlert, Copy, Plus, Trash2, Upload } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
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
import { formatPlannedR, formatR } from "@/lib/format";
import { rangeLabel as marketRange } from "@/lib/backtest/view";
import { tagLabel } from "@/lib/tags/label";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";
import { sizeLabels, symbolOf } from "@/components/trade/size-labels";
import { noCostRateText } from "@/lib/backtest/quick-words";
import { costsApplied, deriveTradeForm, ratesFor, sessionFor, type EntryContext, type Fill, type Option, type TradeForm } from "./entry-context";
import { composeTime, splitTime } from "./fill-time";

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
      <SelectTrigger id={id} aria-label={label} aria-required={required || undefined} className="w-full">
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

/** Parse a typed numeric string into a finite number, or null when empty / half-typed (e.g. "-", "."). */
function parseNum(v: string): number | null {
  const s = v.trim();
  if (s === "" || s === "-" || s === "." || s === "-.") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const numText = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const priceInput = "font-mono tabular-nums";
/** Privacy mode (Ikram, 11 Dec 2026): size and cost inputs are blurred at rest and clear while focused, so a screen share hides them while typing stays checkable. */
const privateInput = "blur-sm focus:blur-none";
/** A fill row: its typed clock, "next day", and raw numeric drafts beside the parsed values (V1.1 P1-5, P0-1). */
type Row = Fill & {
  readonly key: number;
  readonly clock: string;
  readonly nextDay: boolean;
  readonly priceText: string;
  readonly lotsText: string;
  readonly commissionText: string;
  readonly feeText: string;
  readonly swapText: string;
};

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
  startDate,
  edit,
}: {
  initial: TradeForm;
  /** Editing a saved trade (roadmap P0-1): the account stays, and a graded trade's model too (the reason). */
  edit?: { readonly modelLocked: string | null };
  /** The date the form starts on when it starts empty (a session's next market day, V1.2 P2-b). */
  startDate?: string;
  context: EntryContext;
  /** The line under "Trade details" (times, markets). */
  note: string;
  /** Saves the form (the app); without it the lab says nothing is saved. */
  onSave?: (form: TradeForm) => Promise<SaveTradeResult>;
}) {
  const id = useId();
  const router = useRouter();
  const mode = useViewMode((s) => s.mode);
  const nextKey = useRef(initial.fills.length);
  // The date is typed once (V1.1 P1-5): the first fill's, when the form starts filled.
  const firstFillDate = splitTime(initial.fills.find((f) => f.time)?.time ?? "").date;
  const [date, setDate] = useState(() => firstFillDate || startDate || "");
  const [rows, setRows] = useState<Row[]>(() =>
    initial.fills.map((f, i) => {
      const t = splitTime(f.time);
      return {
        ...f,
        key: i,
        clock: t.clock,
        nextDay: t.date !== "" && t.date !== firstFillDate,
        priceText: numText(f.price),
        lotsText: numText(f.lots),
        commissionText: String(f.commission),
        feeText: String(f.fee),
        swapText: String(f.swap ?? 0),
      };
    }),
  );
  const [form, setForm] = useState<Omit<TradeForm, "fills">>(initial);
  const [plannedEntryText, setPlannedEntryText] = useState(() => numText(initial.planned.entry));
  const [stopText, setStopText] = useState(() => numText(initial.stop));
  const [targetText, setTargetText] = useState(() => numText(initial.target));
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const full: TradeForm = {
    ...form,
    fills: rows.map(({ time, side, price, lots, commission, fee, swap }) => ({ time, side, price, lots, commission, fee, swap })),
  };
  const d = deriveTradeForm(full, context);
  // A blank date leaves every fill without a time: say "Date", not "An entry fill" (ux-review V1.2 PR 2).
  const missing = !form.missed && !date && rows.some((r) => r.clock) ? ["Date", ...d.missing.filter((m) => m !== "An entry fill" && m !== "An exit fill")] : d.missing;
  const backtest = !!context.accounts.find((a) => a.id === form.accountId)?.backtest;
  const accountSessions = (context.sessions ?? []).filter((x) => x.accountId === form.accountId);
  const session = sessionFor(form, context);
  const pairSpec = context.instruments.find((i) => i.id === form.pair) ?? null;
  const words = sizeLabels(pairSpec ?? {});
  const { Units } = words;
  // Money in the account's own currency (V1.2 P0-4): a GBP backtest account reads £, never $.
  const symbol = symbolOf(context.accounts.find((a) => a.id === form.accountId)?.currency ?? context.defaultCurrency);
  const usd = (v: number, o?: { signed?: boolean; digits?: number }) => formatMoney(v, symbol, o);
  const instrumentHasCosts = !!(pairSpec?.costs && (pairSpec.costs.commissionPerUnit || pairSpec.costs.feePerTrade || pairSpec.costs.notionalPct));

  useEffect(() => {
    if (focusKey !== null) document.getElementById(`${id}-fill-${focusKey}-time`)?.focus();
  }, [focusKey, id]);

  const set = (patch: Partial<TradeForm>) => {
    setSaved(false);
    setError(null);
    setForm((f) => ({ ...f, ...patch }));
  };
  const setFill = (key: number, patch: Partial<Row>) => {
    setSaved(false);
    setError(null);
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        return { ...next, time: composeTime(date, next.clock, next.nextDay) };
      }),
    );
  };
  const changeDate = (value: string) => {
    setSaved(false);
    setError(null);
    setDate(value);
    setRows((rs) => rs.map((r) => ({ ...r, time: composeTime(value, r.clock, r.nextDay) })));
  };
  /**
   * Duplicate last trade (V1.1 P1-5): its account, pair, model, side, lots and commission (on the exit fill, V1.2 P2-c);
   * never prices or times. Focus moves to the first fill's time and the page says what was copied.
   */
  const last = context.lastTrade ?? null;
  const [dupNote, setDupNote] = useState("");
  const duplicate = () => {
    if (!last) return;
    const exit = last.side === "Buy" ? "Sell" : "Buy";
    set({ ...(last.accountId ? { accountId: last.accountId, backtestSessionId: null } : {}), pair: last.pair, model: last.model, setup: null, discretionary: last.discretionary, missed: false });
    setRows((rs) =>
      rs.map((r, i) => {
        const commission = i === rs.length - 1 ? last.commission : 0;
        return {
          ...r,
          side: i === 0 ? last.side : exit,
          lots: last.lots,
          lotsText: numText(last.lots),
          commission,
          commissionText: String(commission),
          fee: 0,
          feeText: "0",
        };
      }),
    );
    const commission = last.commission ? ` and ${mode === "privacy" ? "its" : usd(last.commission, { signed: false })} commission` : "";
    setDupNote(`Copied ${last.label}: account, pair, model, side, size${commission}. Add this trade's times and prices.`);
    requestAnimationFrame(() => document.getElementById(`${id}-details`)?.closest("section")?.querySelector<HTMLInputElement>('input[aria-label^="Fill 1 time"]')?.focus());
  };
  const addFill = () => {
    const key = nextKey.current++;
    setRows((rs) => [
      ...rs,
      {
        time: "",
        clock: "",
        nextDay: false,
        side: rs[0]?.side === "Buy" ? "Sell" : "Buy",
        price: null,
        priceText: "",
        lots: null,
        lotsText: "",
        commission: 0,
        commissionText: "0",
        fee: 0,
        feeText: "0",
        swap: 0,
        swapText: "0",
        key,
      },
    ]);
    setFocusKey(key);
  };
  /**
   * The session's costs per lot on the exit fills (lots × cost, round turn), entry fills at 0, as
   * quick entry books them; the fields stay editable.
   */
  // V1.2 P0-3: the session's cost per unit, else the instrument's own costs, booked on the exit fills.
  const costs = costsApplied(full, context);
  // What the costs were applied for (sides, prices, sizes): a later change makes them stale, and the page says so (ux-review V1.2 PR 2).
  const costsKey = JSON.stringify(full.fills.map((f) => [f.side, f.price, f.lots]));
  const [appliedFor, setAppliedFor] = useState<string | null>(null);
  const [costsNote, setCostsNote] = useState("");
  const stale = appliedFor !== null && appliedFor !== costsKey;
  const applyCosts = () => {
    if (!costs) return;
    setSaved(false);
    setError(null);
    setRows((rs) =>
      rs.map((r, n) => {
        const commission = costs.fills[n]?.commission ?? r.commission;
        const fee = costs.fills[n]?.fee ?? r.fee;
        return { ...r, commission, commissionText: String(commission), fee, feeText: String(fee) };
      }),
    );
    setAppliedFor(costsKey);
    const total = costs.fills.reduce((t, f) => t + f.commission + f.fee, 0);
    setCostsNote(`Applied ${usd(total, { signed: false })} on the exit fills.`);
  };
  const removeFill = (key: number) => {
    setRows((rs) => rs.filter((r) => r.key !== key));
    addRef.current?.focus();
  };
  const money = (v: number) => (mode === "privacy" ? MASK : usd(v, { signed: false }));
  const veil = mode === "privacy" ? privateInput : undefined;
  const signed = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "");
  const stopInvalid = !form.noStop && d.stopCheck !== null && !d.stopCheck.ok && d.stopCheck.reason !== "no-stop";
  const save = async () => {
    if (!onSave) return setSaved(true);
    setSaving(true);
    setError(null);
    try {
      const result = await onSave(full);
      if (result.ok) {
        router.push(result.href as Route);
        return;
      }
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

      {/* The preview sits beside the form only where the executions table still fits (V1.2 P2-c): by the page's own width, so an open sidebar at 1280 stacks it below instead of scrolling the table. */}
      <div className="@container">
      <div className="grid grid-cols-1 items-start gap-6 @[70rem]:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby={`${id}-details`} className="card-surface flex flex-col gap-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={`${id}-details`} className="type-card-title">
                Trade details
              </h2>
              <p className="type-label text-muted-foreground">{note}</p>
              <p role="status" className="type-label text-foreground">
                {dupNote}
              </p>
            </div>
            {edit ? null : (
            <div className="flex flex-wrap items-center gap-2">
              {last ? (
                <Button variant="ghost" onClick={duplicate} title={`Copies its account, pair, model, side, size and commission: ${last.label}`}>
                  <Copy aria-hidden strokeWidth={1.5} /> Duplicate last trade
                </Button>
              ) : null}
              <Link href={(session && context.importHref === "/import" ? `/import?session=${session.id}` : context.importHref) as Route} className={buttonVariants({ variant: "secondary" })}>
                <Upload aria-hidden strokeWidth={1.5} /> Upload CSV
              </Link>
            </div>
            )}
          </div>

          {context.accounts.length ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field id={`${id}-account`} label="Account" required>
                <Pick id={`${id}-account`} value={form.accountId ?? null} items={ids(context.accounts)} labels={labelsOf(context.accounts)} onChange={(accountId) => {
                  const toBacktest = !!context.accounts.find((a) => a.id === accountId)?.backtest;
                  // A session set the model: it goes with the session. A backtest trade is never a missed one.
                  set({ accountId, backtestSessionId: null, ...(session ? { model: null, setup: null } : {}), ...(toBacktest ? { missed: false } : {}) });
                }} placeholder="Choose account" required disabled={!!edit} />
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
            <Field id={`${id}-model`} label="Model" required={!(context.allowDiscretionary && form.discretionary)} hint={edit?.modelLocked ? edit.modelLocked : backtest ? "The session's model." : context.allowDiscretionary && form.discretionary ? "Optional for a discretionary trade." : undefined}>
              <Pick id={`${id}-model`} value={form.model} items={ids(context.models)} labels={labelsOf(context.models)} onChange={(model) => set({ model, setup: null })} placeholder={backtest ? "Set by the session" : "Choose model"} required={!(context.allowDiscretionary && form.discretionary)} disabled={backtest || !!edit?.modelLocked} />
            </Field>
            <Field id={`${id}-setup`} label="Setup" hint="Optional now; can be added on review.">
              <Pick
                id={`${id}-setup`}
                value={form.setup}
                items={d.setups}
                labels={Object.fromEntries(d.setups.map((s) => [s, tagLabel(s, context.models.find((m) => m.id === form.model)?.label)]))}
                onChange={(setup) => set({ setup })}
                placeholder={form.model ? "Choose setup" : "Choose a model first"}
                disabled={!form.model}
              />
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
                <Input id={`${id}-ptime`} type="datetime-local" aria-required value={form.planned.time} onChange={(e) => set({ planned: { ...form.planned, time: e.target.value } })} />
              </Field>
              <Field id={`${id}-pside`} label="Side" required>
                <Pick id={`${id}-pside`} value={form.planned.side} items={["Buy", "Sell"] as const} onChange={(side) => set({ planned: { ...form.planned, side } })} placeholder="Side" required />
              </Field>
              <Field id={`${id}-pentry`} label="Planned entry" required>
                <Input
                  id={`${id}-pentry`}
                  type="text"
                  aria-required
                  inputMode="decimal"
                  className={priceInput}
                  value={plannedEntryText}
                  onChange={(e) => {
                    const text = e.target.value;
                    setPlannedEntryText(text);
                    set({ planned: { ...form.planned, entry: parseNum(text) } });
                  }}
                />
              </Field>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="w-48">
                <Field id={`${id}-date`} label={context.allowDiscretionary ? "Date" : "Date (UK)"} required>
                  <Input id={`${id}-date`} type="date" aria-required value={date} onChange={(e) => changeDate(e.target.value)} />
                  {session?.range && date && (date < session.range.from || date > session.range.to) ? (
                    <p className="type-label text-warn">{`Outside this session's market dates (${marketRange(session.range.from, session.range.to)}). It still saves.`}</p>
                  ) : null}
                </Field>
              </div>
              <div className="overflow-x-auto">
                <Table className="text-[13px]">
                  <caption className="sr-only">Executions: at least one entry and one exit fill are required</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="type-micro text-muted-foreground">Time (HH:MM)</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Side</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Price</TableHead>
                      <TableHead className="type-micro text-muted-foreground">{Units}</TableHead>
                      <TableHead className="type-micro text-muted-foreground">{`Commission (${symbol.trim()})`}</TableHead>
                      <TableHead className="type-micro text-muted-foreground">{`Fee (${symbol.trim()})`}</TableHead>
                      <TableHead className="type-micro text-muted-foreground">
                        {/* The sign rule is a data-entry rule, so it stays visible (ux-review, V1.1 P0-5). */}
                        {`Swap (${symbol.trim()})`} <span className="block font-normal">+ charge, − credit</span>
                      </TableHead>
                      <TableHead className="sr-only">Remove</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((f, i) => (
                      <TableRow key={f.key}>
                        <TableCell className="min-w-36">
                          <span className="flex items-center gap-1">
                            <Input
                              id={`${id}-fill-${f.key}-time`}
                              aria-label={`Fill ${i + 1} time, HH:MM${f.nextDay ? ", next day" : ""}`}
                              aria-required
                              inputMode="numeric"
                              placeholder="HH:MM"
                              className="w-20 font-mono tabular-nums"
                              value={f.clock}
                              onChange={(e) => setFill(f.key, { clock: e.target.value })}
                              onKeyDown={(e) => {
                                // N: this fill is on the next day (as the backtest row); row 0 is the trade date itself.
                                if (i > 0 && (e.key === "n" || e.key === "N")) {
                                  e.preventDefault();
                                  setFill(f.key, { nextDay: !f.nextDay });
                                }
                              }}
                            />
                            {i > 0 ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-pressed={f.nextDay}
                                aria-label={`+1d: fill ${i + 1} on the next day`}
                                title="On the next day"
                                className={cn("h-7 px-1.5 text-xs", f.nextDay ? "bg-raised text-foreground" : "text-muted-foreground")}
                                onClick={() => setFill(f.key, { nextDay: !f.nextDay })}
                              >
                                +1d
                              </Button>
                            ) : null}
                          </span>
                        </TableCell>
                        <TableCell className="min-w-20">
                          <Pick label={`Fill ${i + 1} side`} value={f.side} items={["Buy", "Sell"] as const} onChange={(side) => setFill(f.key, { side })} placeholder="Side" />
                        </TableCell>
                        <TableCell className="min-w-24">
                          <Input
                            aria-label={`Fill ${i + 1} price`}
                            type="text"
                            aria-required
                            inputMode="decimal"
                            className={priceInput}
                            value={f.priceText}
                            onChange={(e) => {
                              const priceText = e.target.value;
                              setFill(f.key, { priceText, price: parseNum(priceText) });
                            }}
                          />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input
                            aria-label={`Fill ${i + 1} ${words.units}`}
                            type="text"
                            aria-required
                            inputMode="decimal"
                            className={cn(priceInput, veil)}
                            value={f.lotsText}
                            onChange={(e) => {
                              const lotsText = e.target.value;
                              setFill(f.key, { lotsText, lots: parseNum(lotsText) });
                            }}
                          />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input
                            aria-label={`Fill ${i + 1} commission`}
                            type="text"
                            inputMode="decimal"
                            className={cn("tabular-nums", veil)}
                            value={f.commissionText}
                            onChange={(e) => {
                              const commissionText = e.target.value;
                              setFill(f.key, { commissionText, commission: parseNum(commissionText) ?? 0 });
                            }}
                          />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input
                            aria-label={`Fill ${i + 1} fee`}
                            type="text"
                            inputMode="decimal"
                            className={cn("tabular-nums", veil)}
                            value={f.feeText}
                            onChange={(e) => {
                              const feeText = e.target.value;
                              setFill(f.key, { feeText, fee: parseNum(feeText) ?? 0 });
                            }}
                          />
                        </TableCell>
                        <TableCell className="min-w-16">
                          <Input
                            aria-label={`Fill ${i + 1} swap (a charge positive, a credit negative)`}
                            title="A charge positive, a credit negative"
                            type="text"
                            inputMode="decimal"
                            className={cn("tabular-nums", veil)}
                            value={f.swapText}
                            onChange={(e) => {
                              const swapText = e.target.value;
                              setFill(f.key, { swapText, swap: parseNum(swapText) ?? 0 });
                            }}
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
              {(() => {
                // A later fill timed before the first one, the same day, is almost always an overnight close
                // without +1d: say so, rather than leave the reordered fills to read as a stop problem (ux-reviewer).
                const first = rows[0];
                const early = first?.time ? rows.findIndex((r, i) => i > 0 && !r.nextDay && !!r.time && r.time < first.time) : -1;
                return early > 0 ? (
                  <p role="status" className="type-label text-warn">
                    Fill {early + 1} is before fill 1. Closed the next day? Press +1d on fill {early + 1}.
                  </p>
                ) : null;
              })()}
              <Button ref={addRef} variant="ghost" size="sm" className="self-start" onClick={addFill}>
                <Plus aria-hidden strokeWidth={1.5} /> Add execution
              </Button>
              {session && typeof session.costPerLot === "number" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={applyCosts} disabled={!costs}>
                    {stale ? "Apply session costs again" : "Apply session costs"}
                  </Button>
                  <span className="type-label text-muted-foreground">{`${usd(session.costPerLot, { signed: false })} per ${words.unit}, round turn, on the exit fills; it replaces the commission and fees typed.${costs ? "" : " Type the sizes first."}`}</span>
                </div>
              ) : instrumentHasCosts ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={applyCosts} disabled={!costs}>
                    {stale ? "Apply the instrument’s costs again" : "Apply the instrument’s costs"}
                  </Button>
                  <span className="type-label text-muted-foreground">
                    {costs
                      ? "Commission on the exit fills, the fee on the last one; it replaces the commission and fees typed."
                      : full.fills.every((f) => f.price !== null && f.lots !== null)
                        ? noCostRateText(pairSpec!, context.accounts.find((a) => a.id === form.accountId)?.currency ?? context.defaultCurrency, !!session)
                        : "Type the prices and sizes first."}
                  </span>
                </div>
              ) : null}
              {stale ? <p className="type-label text-warn">The sizes or prices changed since costs were applied: apply them again, or check them.</p> : null}
              <p className="sr-only" aria-live="polite">{costsNote}</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field
              id={`${id}-stop`}
              label="Stop loss"
              required={!form.noStop}
              hint={
                stopInvalid && d.stopCheck && !d.stopCheck.ok ? (
                  <span id={`${id}-stop-error`} className="inline-flex items-center gap-1 text-warn">
                    <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> {STOP_WORDS[d.stopCheck.reason]}
                  </span>
                ) : undefined
              }
            >
              <Input
                id={`${id}-stop`}
                type="text"
                inputMode="decimal"
                aria-required={!form.noStop || undefined}
                aria-invalid={stopInvalid || undefined}
                aria-describedby={stopInvalid ? `${id}-stop-error` : undefined}
                className={priceInput}
                value={form.noStop ? "" : stopText}
                onChange={(e) => {
                  const text = e.target.value;
                  setStopText(text);
                  set({ stop: parseNum(text) });
                }}
                disabled={form.noStop}
              />
            </Field>
            <Field id={`${id}-target`} label="Target">
              <Input
                id={`${id}-target`}
                type="text"
                inputMode="decimal"
                className={priceInput}
                value={targetText}
                onChange={(e) => {
                  const text = e.target.value;
                  setTargetText(text);
                  set({ target: parseNum(text) });
                }}
              />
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
              <p role="alert" className="type-label inline-flex items-center gap-1 text-warn">
                <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> {error}
              </p>
            ) : null}
            <Link href={context.backHref as Route} className={buttonVariants({ variant: "secondary" })}>
              Cancel
            </Link>
            <Button disabled={missing.length > 0 || saving} onClick={save} aria-describedby={missing.length ? `${id}-missing` : undefined}>
              {saving ? "Saving…" : edit ? "Save changes" : "Save trade"}
            </Button>
          </div>
          {missing.length ? (
            <div id={`${id}-missing`} className="flex items-start gap-2 self-end text-right">
              <p className="type-label text-muted-foreground">Still needed: {missing.join(" · ")}</p>
            </div>
          ) : null}
        </section>

        <section aria-labelledby={`${id}-preview`} className="card-surface flex flex-col gap-4 p-5 @[70rem]:sticky @[70rem]:top-20">
          <h2 id={`${id}-preview`} className="type-card-title">
            Preview
          </h2>
          {form.missed ? (
            <p className="type-label text-muted-foreground">
              A missed trade has no fills, so no result. Planned {d.plannedR === null ? "R needs entry, stop and target" : formatPlannedR(d.plannedR)}.
            </p>
          ) : d.pipValueNeeded ? (
            <p className="type-label inline-flex items-start gap-1 text-warn">
              <CircleAlert aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0" />
              {session
                ? `This pair is valued in ${d.pipValueNeeded.instrumentCurrency}, and the account is in ${d.pipValueNeeded.currency}. Add a ${d.pipValueNeeded.instrumentCurrency} rate to the session (Edit session) to work out the result.`
                : `This pair's pip value is in ${d.pipValueNeeded.instrumentCurrency}, and the account is in ${d.pipValueNeeded.currency}. The ECB rate between them couldn't be read just now, so the result can't be worked out yet. Try again in a moment.`}
            </p>
          ) : d.r === null ? (
            <p className="type-label text-muted-foreground">
              {d.lotsMatch ? "Enter the pair and an entry and exit fill to see the result." : "Exit size must equal entry size to see the result."}
            </p>
          ) : (
            <div aria-live="polite" className="flex flex-col gap-3">
              {d.r.kind === "ok" && mode !== "currency" && mode !== "pips" ? (
                <p className={cn("type-kpi tabular-nums", TONE[resultOf(d.r.r)])}>{formatR(d.r.r)}</p>
              ) : mode === "pips" && d.grossPips !== null ? (
                <p className={cn("type-kpi font-mono tabular-nums", signed(d.grossPips))}>
                  {d.grossPips > 0 ? "+" : d.grossPips < 0 ? "−" : ""}
                  {Math.abs(d.grossPips).toFixed(1)} <span className="type-label text-muted-foreground">{`gross ${words.steps}`}</span>
                </p>
              ) : d.net !== null ? (
                <p className={cn("type-kpi tabular-nums", mode !== "privacy" && signed(d.net))}>{mode === "privacy" ? MASK : usd(d.net)}</p>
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
                <dd className="text-right tabular-nums">{d.plannedR === null ? "—" : formatPlannedR(d.plannedR)}</dd>
                <dt className="text-muted-foreground">{`Gross ${words.steps}`}</dt>
                <dd className={cn("text-right font-mono tabular-nums", d.grossPips !== null && signed(d.grossPips))}>
                  {d.grossPips === null ? "—" : `${d.grossPips > 0 ? "+" : d.grossPips < 0 ? "−" : ""}${Math.abs(d.grossPips).toFixed(1)}`}
                </dd>
                <dt className="text-muted-foreground">Net after costs</dt>
                <dd className={cn("text-right tabular-nums", mode !== "privacy" && d.net !== null && signed(d.net))}>{d.net === null ? "—" : mode === "privacy" ? MASK : usd(d.net)}</dd>
                <dt className="text-muted-foreground">Commission and fees</dt>
                <dd className="text-right tabular-nums text-muted-foreground">{mode === "privacy" ? MASK : d.commission + d.fees > 0 ? `−${usd(d.commission + d.fees, { signed: false })}` : usd(0, { signed: false })}</dd>
                {d.swap !== 0 ? (
                  <>
                    <dt className="text-muted-foreground">Swap</dt>
                    <dd className="text-right tabular-nums text-muted-foreground">{mode === "privacy" ? MASK : d.swap > 0 ? `−${usd(d.swap, { signed: false })}` : `+${usd(-d.swap, { signed: false })}`}</dd>
                  </>
                ) : null}
                <dt className="text-muted-foreground">{Units}</dt>
                <dd className="text-right font-mono tabular-nums">{mode === "privacy" ? MASK : d.lots === null ? "—" : words.sizeNumber(d.lots)}</dd>
              </dl>
            </div>
          )}
          {form.missed || backtest || !context.sizing ? null : (
            <SizeHelper
              form={full}
              context={context}
              symbol={symbol}
              onUse={(lots) => {
                // The entry fills take the lots; a single exit closes them all.
                const opening = rows[0]?.side;
                const exits = rows.filter((r) => r.side !== opening);
                setRows((rs) => rs.map((r) => (r.side === opening || exits.length === 1 ? { ...r, lots, lotsText: numText(lots) } : r)));
              }}
            />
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
    </div>
  );
}

/**
 * The position-size helper (V1.1 P1-4): lots for the entry and stop typed, from your Risk per trade
 * (or your discretionary cap) on the account's balance now, rounded down so the risk never exceeds it.
 */
function SizeHelper({ form, context, symbol, onUse }: { form: TradeForm; context: EntryContext; symbol: string; onUse: (lots: number) => void }) {
  const usd = (v: number, o?: { signed?: boolean; digits?: number }) => formatMoney(v, symbol, o);
  const mode = useViewMode((s) => s.mode);
  const sizing = context.sizing!;
  // Your cap for this trade, as grading checks it: Risk per trade or the discretionary cap, and the drawdown cut while it is on (Q59).
  const base = form.discretionary ? sizing.discretionRiskPct : sizing.maxRiskPct;
  const cut = sizing.reduced?.[form.accountId ?? ""] ? (sizing.reducedRiskPct ?? null) : null;
  const pct = base === null ? null : cut === null ? base : Math.min(base, cut);
  const instrument = context.instruments.find((i) => i.id === form.pair);
  const account = context.accounts.find((a) => a.id === form.accountId);
  const balance = sizing.balances[form.accountId ?? ""];
  const entryFill = form.fills[0];
  const entry = entryFill?.price ?? null;
  const say = (text: string) => (
    <div className="flex flex-col gap-1 border-t border-border pt-3">
      <p className="type-card-title">Size</p>
      <p className="type-label text-muted-foreground">{text}</p>
    </div>
  );
  if (pct === null) return say(form.discretionary ? "Set a discretionary cap in Settings → Risk to size from it." : "Set your Risk per trade in Settings → Risk to size from it.");
  if (!instrument || entry === null || form.stop === null || form.noStop) return say(`Type the pair, the entry price and the stop to size ${pct}% of the balance.`);
  if (balance === undefined) return say("Choose the account to size on its balance.");
  const size = positionSize({ direction: entryFill!.side === "Buy" ? "long" : "short", entry, stop: form.stop, riskPct: pct, balance, instrument, accountCurrency: account?.currency ?? context.defaultCurrency, rates: ratesFor(form, context) });
  if (!size.ok) {
    const why = { entry: "The entry price isn't a price.", stop: "The stop must be on the loss side of the entry.", risk: "Your risk % is off.", balance: "The account's balance is at or below 0.", "pip-value": "This pair has no pip value in the account's currency." }[size.problem];
    return say(why);
  }
  const hidden = mode === "privacy";
  const words = sizeLabels(instrument);
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3" aria-live="polite">
      <p className="type-card-title">Size</p>
      <p className="flex items-baseline justify-between gap-3">
        <span className="type-label text-muted-foreground">
          {pct}% of {hidden ? MASK : usd(balance, { signed: false, digits: 0 })} on {size.stopPips.toFixed(1)} {words.steps}
        </span>
        <span className="font-mono text-lg font-semibold tabular-nums">{hidden ? MASK : words.size(size.lots)}</span>
      </p>
      <p className="type-label text-muted-foreground tabular-nums">Risks {hidden ? MASK : usd(size.risk, { signed: false })} before costs (rounded down).</p>
      {size.aboveRisk ? (
        <p className="type-label inline-flex items-start gap-1 text-warn">
          <CircleAlert aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0" />
          Even the smallest size risks more than {pct}%: the stop is wide for this balance.
        </p>
      ) : null}
      <Button variant="outline" size="sm" className="self-start" onClick={() => onUse(size.lots)}>
        {hidden ? `Use this size` : `Use ${words.size(size.lots)}`}
      </Button>
    </div>
  );
}
