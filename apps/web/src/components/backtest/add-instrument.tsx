"use client";

import { instrumentIssues, type Instrument } from "@chartemis/core";
import { useId, useRef, useState, useTransition } from "react";
import { CLASS_SPEC } from "@/components/trading-settings/instruments-page";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AddInstrumentResult } from "@/lib/settings/actions";

type FieldKey = "symbol" | "label" | "pipSize" | "pipValue" | "currency";
const FIELDS: readonly FieldKey[] = ["symbol", "label", "pipSize", "pipValue", "currency"];

const CLASSES: readonly { value: Instrument["assetClass"]; label: string }[] = [
  { value: "forex", label: "Forex" },
  { value: "index", label: "Index" },
  { value: "commodity", label: "Commodity" },
  { value: "crypto", label: "Crypto" },
  { value: "stock", label: "Stock" },
  { value: "future", label: "Future" },
  { value: "other", label: "Other" },
];

/** A starting step size and value per class; replaced on a class change only while still the old class's. */
const STEP_DEFAULT: Record<Instrument["assetClass"], { pipSize: string; pipValue: string; example: string }> = {
  forex: { pipSize: "0.0001", pipValue: "10", example: "10 for EUR/USD" },
  index: { pipSize: "1", pipValue: "1", example: "1 for a $1-a-point index CFD" },
  commodity: { pipSize: "0.01", pipValue: "1", example: "1 for gold, 100 oz a lot" },
  crypto: { pipSize: "1", pipValue: "1", example: "1 for 1 BTC" },
  stock: { pipSize: "0.01", pipValue: "0.01", example: "0.01 for one share" },
  future: { pipSize: "0.25", pipValue: "12.5", example: "12.50 for an E-mini S&P 500" },
  other: { pipSize: "0.01", pipValue: "1", example: "the money one step moves one unit" },
};

/** A number as typed: a comma reads as a decimal point; blank or anything else NaN. */
const num = (s: string) => {
  const t = s.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
};

/**
 * Add an instrument without leaving the workbench (V1.2 P1): the few fields a backtest needs, the
 * rest from the asset class (unit, step name, size step), as Settings → Instruments sets them. Costs
 * and the rest are edited there. The row being typed keeps its values: nothing reloads but the list.
 */
export function AddInstrumentDialog({
  open,
  onClose,
  accountCurrency,
  taken,
  add,
  returnFocus,
}: {
  open: boolean;
  onClose: (added?: string) => void;
  accountCurrency: string;
  /** Symbols you already have (active), so a duplicate is named here. */
  taken: readonly string[];
  add: (row: unknown) => Promise<AddInstrumentResult>;
  /** Where focus goes when the dialog closes: the control that opened it. */
  returnFocus?: React.RefObject<HTMLElement | null>;
}) {
  const uid = useId();
  const [v, setV] = useState({ symbol: "", label: "", assetClass: "forex" as Instrument["assetClass"], pipSize: "0.0001", pipValue: "10", currency: accountCurrency });
  const [tried, setTried] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const spec = CLASS_SPEC[v.assetClass];
  const row: Instrument & { archived: false } = {
    id: "00000000-0000-4000-8000-000000000000",
    symbol: v.symbol.trim(),
    label: v.label.trim() || v.symbol.trim(),
    assetClass: v.assetClass,
    pipSize: num(v.pipSize),
    pipValue: { kind: "fixed", amount: num(v.pipValue), currency: v.currency.trim().toUpperCase() },
    unit: spec.unit,
    stepName: spec.stepName,
    sizeStep: spec.sizeStep,
    minSize: spec.minSize,
    costs: { commissionPerUnit: null, feePerTrade: null, notionalPct: null },
    archived: false,
  };
  const duplicate = taken.some((s) => s.toUpperCase() === row.symbol.toUpperCase());
  // Each problem on its own field, in this dialog's words: no "Instrument 1:" from the list's check.
  const byField: Partial<Record<FieldKey, string>> = {};
  if (duplicate) byField.symbol = `${row.symbol} is already one of your instruments.`;
  for (const i of instrumentIssues([row])) {
    const part = i.field.split(":").pop() ?? "";
    const k: FieldKey | null = part === "symbol" || part === "label" || part === "pipSize" || part === "pipValue" || part === "currency" ? part : null;
    if (!k || byField[k]) continue;
    const text = i.message.replace(/^.*?(: | needs )/, (m) => (m.endsWith("needs ") ? "Needs " : ""));
    byField[k] = text.charAt(0).toUpperCase() + text.slice(1);
  }
  const issues = FIELDS.filter((k) => byField[k]);
  const fieldRefs = useRef<Partial<Record<FieldKey, HTMLInputElement | null>>>({});
  const set = (k: keyof typeof v) => (x: string) => {
    setV((o) => {
      if (k !== "assetClass") return { ...o, [k]: x };
      const was = STEP_DEFAULT[o.assetClass];
      const next = STEP_DEFAULT[x as Instrument["assetClass"]];
      // A step or value you typed yourself is kept; one still the old class's follows the class.
      return { ...o, assetClass: x as Instrument["assetClass"], pipSize: o.pipSize === was.pipSize ? next.pipSize : o.pipSize, pipValue: o.pipValue === was.pipValue ? next.pipValue : o.pipValue };
    });
    setMessage(null);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (issues.length) {
      fieldRefs.current[issues[0]!]?.focus();
      return;
    }
    start(async () => {
      const res = await add({ ...row, id: crypto.randomUUID() });
      if (res.ok) onClose(row.symbol);
      else setMessage(res.message);
    });
  };
  const field = (k: "symbol" | "label" | "pipSize" | "pipValue" | "currency", label: string, opts: { mono?: boolean; placeholder?: string; hint?: string } = {}) => (
    <label className="flex flex-col gap-1.5" htmlFor={`${uid}-${k}`}>
      <span className="type-label font-medium">{label}</span>
      <Input
        id={`${uid}-${k}`}
        ref={(el) => {
          fieldRefs.current[k] = el;
        }}
        value={v[k]}
        onChange={(e) => set(k)(e.target.value)}
        placeholder={opts.placeholder}
        className={opts.mono ? "font-mono" : undefined}
        autoComplete="off"
        autoFocus={k === "symbol"}
        aria-invalid={tried && byField[k] ? true : undefined}
        aria-describedby={tried && byField[k] ? `${uid}-${k}-problem` : undefined}
      />
      {tried && byField[k] ? (
        <span id={`${uid}-${k}-problem`} className="type-label text-ochre">
          {byField[k]}
        </span>
      ) : opts.hint ? (
        <span className="type-label text-muted-foreground">{opts.hint}</span>
      ) : null}
    </label>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" finalFocus={returnFocus}>
        <DialogHeader>
          <DialogTitle>Add an instrument</DialogTitle>
          <DialogDescription>Saved to your instruments. Costs and the rest are in Settings → Instruments.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-busy={pending || undefined}>
          <div className="grid grid-cols-2 gap-3">
            {field("symbol", "Symbol", { placeholder: "e.g. GBPUSD" })}
            {field("label", "Name", { placeholder: "e.g. GBP/USD" })}
          </div>
          <label className="flex flex-col gap-1.5" htmlFor={`${uid}-class`}>
            <span className="type-label font-medium">Asset class</span>
            <Select items={CLASSES} value={v.assetClass} onValueChange={(x) => typeof x === "string" && set("assetClass")(x)}>
              <SelectTrigger id={`${uid}-class`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLASSES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="type-label text-muted-foreground">{`Sized in ${spec.unit}s, priced in ${spec.stepName}s.`}</span>
          </label>
          <div className="grid grid-cols-3 gap-3">
            {field("pipSize", `${spec.stepName[0]!.toUpperCase()}${spec.stepName.slice(1)} size`, { mono: true })}
            {field("pipValue", `Value of 1 ${spec.stepName} per ${spec.unit}`, { mono: true })}
            {field("currency", "Currency", { placeholder: accountCurrency })}
          </div>
          <p className="type-label -mt-2 text-muted-foreground">{`e.g. ${STEP_DEFAULT[v.assetClass].example}. Your R is worked out from these.`}</p>
          {message ? (
            <p className="type-label text-ochre" role="alert">
              {message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onClose()}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add instrument"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
