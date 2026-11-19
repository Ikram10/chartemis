"use client";

import { ArrowLeft, CircleAlert, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { NoStopFlag } from "@/components/flags";
import { TagChip } from "@/components/tag-chip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, useViewMode } from "@/lib/view-mode";
import { deriveForm, MODELS, PAIRS, type Fill, type TradeForm } from "@/lab/trade-entry";

function Field({ label, required, children, hint }: { label: string; required?: boolean; children: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="type-label text-muted-foreground">
        {label}
        {required ? <span className="ml-1 text-ochre">· required</span> : null}
      </span>
      {children}
      {hint ? <span className="type-label text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

function Pick<T extends string>({ label, value, items, onChange, placeholder, disabled }: { label: string; value: T | null; items: readonly T[]; onChange: (v: T) => void; placeholder: string; disabled?: boolean }) {
  return (
    <Select items={items.map((i) => ({ value: i, label: i }))} value={value} onValueChange={(v) => v && onChange(v as T)} disabled={disabled}>
      <SelectTrigger aria-label={label} className="h-9 w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i} value={i}>
            {i}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const num = (v: string) => (v.trim() === "" ? null : Number(v));
const priceInput = "h-9 font-mono tabular-nums";

/**
 * Add trade (design-direction §2.5, `222a3bbd`): the executions table, plus Chartemis's stop,
 * target, model, setup, "Missed trade" and a live preview from core (Ikram, 19 Nov 2026).
 * Required: pair, an entry and an exit fill, a stop (or "No stop") and the model.
 */
export function AddTrade({ initial }: { initial: TradeForm }) {
  const id = useId();
  const mode = useViewMode((s) => s.mode);
  const [form, setForm] = useState<TradeForm>(initial);
  const [saved, setSaved] = useState(false);
  const d = deriveForm(form);
  const set = (patch: Partial<TradeForm>) => {
    setSaved(false);
    setForm((f) => ({ ...f, ...patch }));
  };
  const setFill = (i: number, patch: Partial<Fill>) => set({ fills: form.fills.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const money = (v: number) => (mode === "privacy" ? MASK : formatUsd(v, { signed: false }));
  const lotsText = (v: number) => (mode === "privacy" ? MASK : v.toFixed(2));

  return (
    <div className="flex flex-col gap-6">
      <Link href="/lab/trades/table" className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> Back
      </Link>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby={`${id}-details`} className="card-surface flex flex-col gap-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={`${id}-details`} className="type-card-title">
                Trade details · FTMO 100k · Challenge
              </h2>
              <p className="type-label text-muted-foreground">Times in UK time (Europe/London). Forex only.</p>
            </div>
            <Link href="/lab/import" className={buttonVariants({ variant: "secondary" })}>
              <Upload aria-hidden strokeWidth={1.5} /> Upload CSV
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Pair" required>
              <Pick label="Pair" value={form.pair} items={PAIRS} onChange={(pair) => set({ pair })} placeholder="Choose pair" />
            </Field>
            <Field label="Model" required>
              <Pick label="Model" value={form.model} items={MODELS} onChange={(model) => set({ model, setup: null })} placeholder="Choose model" />
            </Field>
            <Field label="Setup" hint="Optional now; can be added on review.">
              <Pick label="Setup" value={form.setup} items={d.setups} onChange={(setup) => set({ setup })} placeholder={form.model ? "Choose setup" : "Choose a model first"} disabled={!form.model} />
            </Field>
          </div>

          <label className="flex items-center gap-3 self-start">
            <Switch checked={form.missed} onCheckedChange={(missed) => set({ missed })} aria-describedby={`${id}-missed`} />
            <span className="text-sm">Missed trade</span>
            <span id={`${id}-missed`} className="type-label text-muted-foreground">
              Not taken; kept out of reports by default.
            </span>
          </label>

          {form.missed ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Planned time (UK)" required>
                <Input type="datetime-local" aria-label="Planned time" className="h-9" value={form.planned.time} onChange={(e) => set({ planned: { ...form.planned, time: e.target.value } })} />
              </Field>
              <Field label="Side" required>
                <Pick label="Planned side" value={form.planned.side} items={["Buy", "Sell"] as const} onChange={(side) => set({ planned: { ...form.planned, side } })} placeholder="Side" />
              </Field>
              <Field label="Planned entry" required>
                <Input aria-label="Planned entry" inputMode="decimal" className={priceInput} value={form.planned.entry ?? ""} onChange={(e) => set({ planned: { ...form.planned, entry: num(e.target.value) } })} />
              </Field>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="overflow-x-auto">
                <Table className="text-[13px]">
                  <caption className="sr-only">Executions</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="type-micro text-muted-foreground">Date &amp; time (UK)</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Side</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Price</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Lots</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Commission $</TableHead>
                      <TableHead className="type-micro text-muted-foreground">Fee $</TableHead>
                      <TableHead className="sr-only">Remove</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {form.fills.map((f, i) => (
                      <TableRow key={i}>
                        <TableCell className="min-w-52">
                          <Input type="datetime-local" step={1} aria-label={`Fill ${i + 1} time`} className="h-9" value={f.time} onChange={(e) => setFill(i, { time: e.target.value })} />
                        </TableCell>
                        <TableCell className="min-w-24">
                          <Pick label={`Fill ${i + 1} side`} value={f.side} items={["Buy", "Sell"] as const} onChange={(side) => setFill(i, { side })} placeholder="Side" />
                        </TableCell>
                        <TableCell className="min-w-28">
                          <Input aria-label={`Fill ${i + 1} price`} inputMode="decimal" className={priceInput} value={f.price ?? ""} onChange={(e) => setFill(i, { price: num(e.target.value) })} />
                        </TableCell>
                        <TableCell className="min-w-20">
                          <Input
                            aria-label={`Fill ${i + 1} lots`}
                            inputMode="decimal"
                            type={mode === "privacy" ? "password" : "text"}
                            className={priceInput}
                            value={f.lots ?? ""}
                            onChange={(e) => setFill(i, { lots: num(e.target.value) })}
                          />
                        </TableCell>
                        <TableCell className="min-w-24">
                          <Input
                            aria-label={`Fill ${i + 1} commission`}
                            inputMode="decimal"
                            type={mode === "privacy" ? "password" : "text"}
                            className="h-9 tabular-nums"
                            value={f.commission}
                            onChange={(e) => setFill(i, { commission: num(e.target.value) ?? 0 })}
                          />
                        </TableCell>
                        <TableCell className="min-w-20">
                          <Input aria-label={`Fill ${i + 1} fee`} inputMode="decimal" type={mode === "privacy" ? "password" : "text"} className="h-9 tabular-nums" value={f.fee} onChange={(e) => setFill(i, { fee: num(e.target.value) ?? 0 })} />
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove fill ${i + 1}`} onClick={() => set({ fills: form.fills.filter((_, j) => j !== i) })}>
                            <Trash2 aria-hidden strokeWidth={1.5} />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => set({ fills: [...form.fills, { time: "", side: form.fills[0]?.side === "Buy" ? "Sell" : "Buy", price: null, lots: null, commission: 0, fee: 0 }] })}
              >
                <Plus aria-hidden strokeWidth={1.5} /> Add execution
              </Button>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Stop loss" required={!form.noStop}>
              <Input aria-label="Stop loss" inputMode="decimal" className={priceInput} value={form.stop ?? ""} onChange={(e) => set({ stop: num(e.target.value) })} disabled={form.noStop} />
            </Field>
            <Field label="Target">
              <Input aria-label="Target" inputMode="decimal" className={priceInput} value={form.target ?? ""} onChange={(e) => set({ target: num(e.target.value) })} />
            </Field>
            <label className="flex items-center gap-2.5 self-end pb-2 text-sm">
              <Checkbox checked={form.noStop} onCheckedChange={(noStop) => set({ noStop: Boolean(noStop) })} aria-label="No stop" />
              No stop (saves with the No stop flag)
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            {saved ? <p role="status" className="type-label text-muted-foreground">Lab only: nothing is saved.</p> : null}
            <Link href="/lab/trades/table" className={buttonVariants({ variant: "secondary" })}>
              Cancel
            </Link>
            <Button disabled={d.missing.length > 0} onClick={() => setSaved(true)} aria-describedby={d.missing.length ? `${id}-missing` : undefined}>
              Save trade
            </Button>
          </div>
          {d.missing.length ? (
            <div id={`${id}-missing`} className="flex items-start gap-2 self-end text-right">
              <CircleAlert aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 text-ochre" />
              <p className="type-label text-muted-foreground">Still needed: {d.missing.join(" · ")}</p>
            </div>
          ) : null}
        </section>

        <section aria-labelledby={`${id}-preview`} className="card-surface flex flex-col gap-4 p-5 xl:sticky xl:top-4">
          <h2 id={`${id}-preview`} className="type-card-title">
            Preview
          </h2>
          {form.missed ? (
            <p className="type-label text-muted-foreground">A missed trade has no fills, so no result. Planned {d.plannedR === null ? "R needs entry, stop and target" : `${d.plannedR.toFixed(2)}R`}.</p>
          ) : d.r === null ? (
            <p className="type-label text-muted-foreground">Enter the pair and an entry and exit fill to see the result.</p>
          ) : (
            <div aria-live="polite" className="flex flex-col gap-3">
              {d.r.kind === "ok" ? (
                <p className={cn("type-kpi tabular-nums", d.r.r > 0.1 ? "text-laurel" : d.r.r < -0.1 ? "text-terracotta" : "text-muted-foreground")}>{formatR(d.r.r)}</p>
              ) : (
                <NoStopFlag reason={d.r.kind === "invalid-stop" ? d.r.reason : "no-stop"} className="self-start" />
              )}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                <dt className="text-muted-foreground">Risk</dt>
                <dd className="text-right tabular-nums">{d.r.kind === "ok" ? money(d.r.risk) : "No stop, no risk"}</dd>
                <dt className="text-muted-foreground">Planned</dt>
                <dd className="text-right tabular-nums">{d.plannedR === null ? "—" : `${d.plannedR.toFixed(2)}R`}</dd>
                <dt className="text-muted-foreground">Gross pips</dt>
                <dd className="text-right font-mono tabular-nums">{d.grossPips === null ? "—" : `${d.grossPips > 0 ? "+" : ""}${d.grossPips.toFixed(1)}`}</dd>
                <dt className="text-muted-foreground">Net after costs</dt>
                <dd className="text-right tabular-nums">{d.net === null ? "—" : mode === "privacy" ? MASK : formatUsd(d.net)}</dd>
                <dt className="text-muted-foreground">Commission and fees</dt>
                <dd className="text-right tabular-nums">{money(d.commission + d.fees)}</dd>
                <dt className="text-muted-foreground">Lots</dt>
                <dd className="text-right font-mono tabular-nums">{lotsText(d.lots)}</dd>
              </dl>
            </div>
          )}
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <p className="type-label text-muted-foreground">From the first fill&rsquo;s time</p>
            <div className="flex flex-wrap gap-2">
              {d.window ? <TagChip category="executionWindow" value={d.window} /> : <span className="type-label text-muted-foreground">Outside the execution windows</span>}
              {d.session ? <TagChip category="session" value={d.session} /> : null}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
