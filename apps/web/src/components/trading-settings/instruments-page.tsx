"use client";

import { instrumentSpec, PIP_VALUE_DEFAULT_CURRENCY, type Instrument, type PipValueRule, type SizeUnit, type StepName } from "@chartemis/core";
import { Archive, ArrowDown, ArrowUp, ChevronDown, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { focusSoon } from "@/components/editing/editing";
import { InfoTip } from "@/components/info-tip";
import { uid } from "@/components/models-next/store";
import { Pick } from "@/components/settings/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Issues, NumberInput, SaveBar } from "./parts";
import { ContractCheck } from "./contract-check";
import { issueFor, useIssues, useSettings, type InstrumentRow } from "./store";

const CLASSES: readonly { value: Instrument["assetClass"]; label: string }[] = [
  { value: "forex", label: "Forex" },
  { value: "index", label: "Index" },
  { value: "commodity", label: "Commodity" },
  { value: "crypto", label: "Crypto" },
  { value: "stock", label: "Stock" },
  { value: "future", label: "Future" },
  { value: "other", label: "Other" },
];
const UNITS: readonly { value: SizeUnit; label: string }[] = [
  { value: "lot", label: "Lot" },
  { value: "share", label: "Share" },
  { value: "contract", label: "Contract" },
  { value: "coin", label: "Coin" },
  { value: "unit", label: "Unit" },
];
const STEPS: readonly { value: StepName; label: string }[] = [
  { value: "pip", label: "Pip" },
  { value: "tick", label: "Tick" },
  { value: "point", label: "Point" },
];
const PIP_RULES: readonly { value: PipValueRule["kind"]; label: string }[] = [
  { value: "fixed", label: "Fixed per unit" },
  { value: "quoteDivided", label: "Divided by the price" },
];

/** The spec fields the "Contract and costs" panel holds (its problems open it). */
const SPEC_PARTS = ["unit", "stepName", "currency", "sizeStep", "minSize", "commission", "fee", "notional"] as const;

/**
 * What an asset class usually trades in (ui-reviewer, 6 Dec 2026): choosing the class sets the unit,
 * the price step's name and the size step while they are still the previous class's (or unset), so a
 * future is contracts in ticks in one choice. Values you set yourself are never overwritten.
 */
export const CLASS_SPEC: Readonly<Record<Instrument["assetClass"], { unit: SizeUnit; stepName: StepName; sizeStep: number; minSize: number }>> = {
  forex: { unit: "lot", stepName: "pip", sizeStep: 0.01, minSize: 0.01 },
  index: { unit: "lot", stepName: "point", sizeStep: 0.01, minSize: 0.01 },
  commodity: { unit: "lot", stepName: "point", sizeStep: 0.01, minSize: 0.01 },
  crypto: { unit: "coin", stepName: "point", sizeStep: 0.001, minSize: 0.001 },
  stock: { unit: "share", stepName: "point", sizeStep: 1, minSize: 1 },
  future: { unit: "contract", stepName: "tick", sizeStep: 1, minSize: 1 },
  other: { unit: "unit", stepName: "point", sizeStep: 0.01, minSize: 0.01 },
};

/** The class and, when the row's spec is still the old class's (or core's defaults), the new class's spec. */
export function classPatch(r: InstrumentRow, next: Instrument["assetClass"]): Partial<InstrumentRow> {
  const spec = instrumentSpec(r);
  const was = CLASS_SPEC[r.assetClass];
  const isDefault = spec.unit === "lot" && spec.stepName === "pip" && spec.sizeStep === 0.01 && spec.minSize === 0.01;
  const isOld = spec.unit === was.unit && spec.stepName === was.stepName && spec.sizeStep === was.sizeStep && spec.minSize === was.minSize;
  return isDefault || isOld ? { assetClass: next, ...CLASS_SPEC[next] } : { assetClass: next };
}


/** "Sized in lots (0.01 steps) · priced in pips · USD · no costs": the row's spec and costs at a glance. */
export function specSummary(r: InstrumentRow): string {
  const spec = instrumentSpec(r);
  const c = spec.costs;
  const currency = (r.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
  const costs = [
    c.commissionPerUnit ? `${currency} ${c.commissionPerUnit} per ${spec.unit} round turn` : null,
    c.notionalPct ? `${c.notionalPct}% of notional` : null,
    c.feePerTrade ? `${currency} ${c.feePerTrade} a trade` : null,
  ].filter(Boolean);
  const sized = spec.sizeStep === 1 ? `whole ${spec.unit}s` : `${spec.unit}s (${spec.sizeStep} steps)`;
  const least = spec.minSize !== spec.sizeStep ? `, at least ${spec.minSize}` : "";
  return `Sized in ${sized}${least} · priced in ${spec.stepName}s · ${currency} · ${costs.length ? costs.join(", ") : "no costs"}`;
}

function TextCell({
  id,
  value,
  label,
  onCommit,
  className,
  invalid,
  describedBy,
}: {
  id?: string;
  value: string;
  label: string;
  onCommit: (v: string) => void;
  className?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <Input
      id={id}
      key={value}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      defaultValue={value}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (!v) e.target.value = value;
        else if (v !== value) onCommit(v);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") (e.target as HTMLInputElement).value = value;
      }}
      className={className ?? "h-8 w-full"}
    />
  );
}

/**
 * The contract spec and costs (V1.2 P0-2 to P0-4): what a unit and a price step are called, the size
 * step and the smallest size, the pip value's currency, and the instrument's own costs (in that currency).
 */
function SpecDetails({
  r,
  update,
  field,
  showContractCheck = false,
}: {
  r: InstrumentRow;
  update: (patch: Partial<InstrumentRow>, label: string) => void;
  field: (part: string) => string[];
  showContractCheck?: boolean;
}) {
  const spec = instrumentSpec(r);
  const currency = (r.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
  const costs = (patch: Partial<NonNullable<InstrumentRow["costs"]>>, label: string) => update({ costs: { ...spec.costs, ...patch } }, label);
  const issues = `instrument-${r.id}-issues`;
  const hintId = (key: string) => `spec-hint-${r.id}-${key}`;
  /** A control's description: its hint and the row's problems. */
  const described = (key: string) => `${hintId(key)} ${issues}`;
  const cell = (key: string, label: string, control: React.ReactNode, hint: string) => (
    <div className="flex flex-col gap-1">
      <span aria-hidden className="type-label text-muted-foreground">
        {label}
      </span>
      {control}
      <span id={hintId(key)} className="type-label text-muted-foreground">
        {hint}
      </span>
    </div>
  );
  return (
    <div id={`instrument-spec-${r.id}`} role="group" aria-label={`${r.symbol} contract and costs`} className="grid grid-cols-1 gap-3 rounded-md bg-raised p-3 sm:grid-cols-2 lg:grid-cols-4">
      {cell(
        "unit",
        "Unit",
        <Pick id={`unit-${r.id}`} label={`${r.symbol}: unit`} aria-describedby={described("unit")} value={spec.unit} options={UNITS} onChange={(v) => update({ unit: v }, `${r.symbol}: sized in ${v}s.`)} />,
        "What one of size is called",
      )}
      {cell(
        "step",
        "Price step",
        <Pick
          id={`step-name-${r.id}`}
          label={`${r.symbol}: price step name`}
          aria-describedby={described("step")}
          value={spec.stepName}
          options={STEPS}
          onChange={(v) => update({ stepName: v }, `${r.symbol}: priced in ${v}s.`)}
        />,
        "What one price step is called",
      )}
      {cell(
        "size-step",
        "Size step",
        <NumberInput
          label={`${r.symbol}: size step`}
          step="any"
          min={0}
          value={spec.sizeStep}
          invalid={field("sizeStep").length > 0}
          describedBy={described("size-step")}
          className="w-28 font-mono"
          onCommit={(v) => update({ sizeStep: v, ...(spec.minSize < v ? { minSize: v } : {}) }, `${r.symbol} size step ${v}.`)}
        />,
        "1 for whole contracts or shares",
      )}
      {cell(
        "min-size",
        "Smallest size",
        <NumberInput
          label={`${r.symbol}: smallest size`}
          step="any"
          min={0}
          value={spec.minSize}
          invalid={field("minSize").length > 0}
          describedBy={described("min-size")}
          className="w-28 font-mono"
          onCommit={(v) => update({ minSize: v }, `${r.symbol} smallest size ${v}.`)}
        />,
        "A whole number of size steps",
      )}
      {cell(
        "currency",
        "Value currency",
        <TextCell
          value={currency}
          label={`${r.symbol}: currency of the ${spec.stepName} value and costs`}
          invalid={field("currency").length > 0}
          describedBy={described("currency")}
          className="h-8 w-24 font-mono uppercase"
          onCommit={(v) => update({ pipValue: { ...r.pipValue, currency: v.toUpperCase() } }, `${r.symbol} valued in ${v.toUpperCase()}.`)}
        />,
        "The account's currency, unless a backtest session gives a rate",
      )}
      {cell(
        "commission",
        `Commission per ${spec.unit} (${currency})`,
        <NumberInput
          label={`${r.symbol}: commission per ${spec.unit}, round turn, ${currency}`}
          step="any"
          min={0}
          value={spec.costs.commissionPerUnit}
          invalid={field("commission").length > 0}
          describedBy={described("commission")}
          className="w-28 font-mono"
          onCommit={(v) => costs({ commissionPerUnit: v }, `${r.symbol} commission ${v} per ${spec.unit}.`)}
          onClear={() => costs({ commissionPerUnit: null }, `${r.symbol}: no commission.`)}
        />,
        "Round turn; blank for none",
      )}
      {cell(
        "notional",
        "% of notional",
        <NumberInput
          label={`${r.symbol}: percent of notional, on entry and exit`}
          step="any"
          min={0}
          value={spec.costs.notionalPct}
          invalid={field("notional").length > 0}
          describedBy={described("notional")}
          className="w-28 font-mono"
          suffix="%"
          onCommit={(v) => costs({ notionalPct: v }, `${r.symbol} ${v}% of notional.`)}
          onClear={() => costs({ notionalPct: null }, `${r.symbol}: no % of notional.`)}
        />,
        "On the entry and the exit, e.g. a crypto taker fee",
      )}
      {cell(
        "fee",
        `Fee per trade (${currency})`,
        <NumberInput
          label={`${r.symbol}: fee per trade, ${currency}`}
          step="any"
          min={0}
          value={spec.costs.feePerTrade}
          invalid={field("fee").length > 0}
          describedBy={described("fee")}
          className="w-28 font-mono"
          onCommit={(v) => costs({ feePerTrade: v }, `${r.symbol} fee ${v} a trade.`)}
          onClear={() => costs({ feePerTrade: null }, `${r.symbol}: no fee.`)}
        />,
        "Once per trade",
      )}
      {showContractCheck ? (
        <div className="sm:col-span-2 lg:col-span-4">
          <ContractCheck instrument={{ ...r, sizeStep: spec.sizeStep, minSize: spec.minSize }} />
        </div>
      ) : null}
    </div>
  );
}

const HEADER_GRID = "hidden xl:grid xl:grid-cols-[7rem_minmax(8rem,1fr)_7rem_6.5rem_minmax(14rem,1.2fr)_6.5rem] xl:items-center xl:gap-2";
const ROW_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-[7rem_minmax(8rem,1fr)_7rem_6.5rem_minmax(14rem,1.2fr)_6.5rem] xl:items-center xl:gap-2";

/**
 * Instruments (3R-ii-a; V1.2 P0-2 to P0-4): what you trade, each with its step size and value, its
 * unit, size step and own costs, so sizes and costs come from your list.
 */
export function InstrumentsSettingsPage({
  openAll = false,
  showContractCheck = false,
}: { openAll?: boolean; showContractCheck?: boolean } = {}) {
  const rows = useSettings((s) => s.instruments);
  const template = useSettings((s) => s.template);
  const changeInstruments = useSettings((s) => s.changeInstruments);
  const issues = useIssues().instruments;
  const [showArchived, setShowArchived] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => (openAll ? new Set(rows.map((r) => r.id)) : new Set()));
  const show = (id: string) => setOpen((o) => new Set([...o, id]));
  const toggle = (id: string) => setOpen((o) => (o.has(id) ? new Set([...o].filter((x) => x !== id)) : new Set([...o, id])));
  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);
  const update = (id: string, patch: Partial<InstrumentRow>, label: string) => changeInstruments((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)), label);
  const move = (id: string, by: -1 | 1) =>
    changeInstruments(
      (list) => {
        const live = list.filter((r) => !r.archived);
        const at = live.findIndex((r) => r.id === id);
        const to = at + by;
        if (at < 0 || to < 0 || to >= live.length) return list;
        const next = [...live];
        [next[at], next[to]] = [next[to]!, next[at]!];
        return [...next, ...list.filter((r) => r.archived)];
      },
      `${rows.find((r) => r.id === id)?.symbol} moved ${by < 0 ? "up" : "down"}.`,
    );
  /**
   * A new instrument starts in your first one's class and currency (or the template's), with that
   * class's usual spec and no costs (ui-reviewer: a future added after EUR/USD never inherits forex lots
   * or a forex commission). Never a built-in rule.
   */
  const add = () => {
    const taken = new Set(rows.map((r) => r.symbol.toUpperCase()));
    let symbol = "NEW";
    for (let n = 2; taken.has(symbol); n++) symbol = `NEW${n}`;
    const like = active[0] ?? template?.instruments[0];
    const assetClass = like?.assetClass ?? "other";
    const id = uid();
    changeInstruments(
      (list) => [
        ...list,
        {
          id,
          symbol,
          label: "New instrument",
          assetClass,
          pipSize: like?.pipSize ?? 1,
          pipValue: { kind: like?.pipValue.kind ?? "fixed", amount: like?.pipValue.amount ?? 1, ...(like?.pipValue.currency ? { currency: like.pipValue.currency } : {}) },
          ...CLASS_SPEC[assetClass],
          costs: { commissionPerUnit: null, feePerTrade: null, notionalPct: null },
          archived: false,
        },
      ],
      "Instrument added.",
    );
    focusSoon(`instrument-symbol-${id}`);
  };
  const archive = (r: InstrumentRow, i: number) => {
    const next = active[i + 1] ?? active[i - 1];
    update(r.id, { archived: true }, `${r.symbol} archived.`);
    focusSoon(next ? `instrument-symbol-${next.id}` : "add-instrument");
  };
  const field = (id: string, part: string) => issueFor(issues, `instrument:${id}:${part}`);

  return (
    <div className="flex flex-col gap-4">
      <SaveBar scope="instruments" templateNote="Adds the template's instruments and updates yours with the same symbol; yours it lacks are archived. You can undo it." />
      <section aria-labelledby="instruments" className="card-surface flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="instruments" className="type-card-title">
            Your instruments
          </h2>
          <Button id="add-instrument" variant="secondary" size="sm" onClick={add}>
            <Plus aria-hidden strokeWidth={1.5} /> Add instrument
          </Button>
        </div>
        <p className="type-label text-muted-foreground">What you trade. Open Contract and costs for its unit, sizing and fees.</p>
        <Issues id="instruments-issues" messages={issueFor(issues, "instruments")} />
        {active.length ? (
          <div role="table" aria-label="Your instruments" className="flex flex-col">
            <div role="row" className={`${HEADER_GRID} border-b border-border pb-2 type-label text-muted-foreground`}>
              <span role="columnheader">Symbol</span>
              <span role="columnheader">Name</span>
              <span role="columnheader">Asset class</span>
              <span role="columnheader" className="inline-flex items-center gap-1">
                Step size
                <InfoTip label="About step size" text="The price move of one pip, tick or point: 0.0001 for most currency pairs, 0.25 for ES, 0.01 for a stock." />
              </span>
              <span role="columnheader" className="inline-flex items-center gap-1">
                Value per step, per unit
                <InfoTip
                  label="About value per step"
                  text="What one step is worth for one lot, share, contract or coin: a fixed amount, or an amount divided by the price for a pair whose first currency is the value's (USD/CAD in USD)."
                />
              </span>
              <span role="columnheader" className="sr-only">
                Order and archive
              </span>
            </div>
            {active.map((r, i) => {
              const spec = instrumentSpec(r);
              const currency = (r.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
              const specInvalid = SPEC_PARTS.some((p) => field(r.id, p).length > 0);
              const all = [...field(r.id, "symbol"), ...field(r.id, "label"), ...field(r.id, "assetClass"), ...field(r.id, "pipSize"), ...field(r.id, "pipValue"), ...SPEC_PARTS.flatMap((p) => field(r.id, p))];
              const isOpen = open.has(r.id) || specInvalid;
              return (
                <div role="rowgroup" key={r.id} className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0 xl:gap-1 xl:py-2">
                  <div role="row" className={ROW_GRID}>
                    <span role="cell" className="flex flex-col gap-1">
                      <span aria-hidden className="type-micro text-muted-foreground xl:hidden">
                        Symbol
                      </span>
                      <TextCell
                        id={`instrument-symbol-${r.id}`}
                        value={r.symbol}
                        label={`Symbol: ${r.symbol}`}
                        invalid={field(r.id, "symbol").length > 0}
                        describedBy={`instrument-${r.id}-issues`}
                        className="h-8 w-full font-mono"
                        onCommit={(v) => update(r.id, { symbol: v.toUpperCase() }, `Symbol ${v.toUpperCase()}.`)}
                      />
                    </span>
                    <span role="cell" className="flex flex-col gap-1 sm:col-span-2 xl:col-span-1">
                      <span aria-hidden className="type-micro text-muted-foreground xl:hidden">
                        Name
                      </span>
                      <TextCell value={r.label} label={`Name: ${r.label}`} invalid={field(r.id, "label").length > 0} onCommit={(v) => update(r.id, { label: v }, `Renamed to ${v}.`)} />
                    </span>
                    <span role="cell" className="flex flex-col gap-1">
                      <span aria-hidden className="type-micro text-muted-foreground xl:hidden">
                        Asset class
                      </span>
                      <Pick
                        id={`class-${r.id}`}
                        label={`${r.symbol}: asset class`}
                        value={r.assetClass}
                        options={CLASSES}
                        onChange={(v) => {
                          const patch = classPatch(r, v);
                          const label = CLASSES.find((c) => c.value === v)!.label;
                          update(r.id, patch, patch.unit ? `${r.symbol}: ${label}, sized in ${patch.unit}s, priced in ${patch.stepName}s.` : `${r.symbol}: ${label}.`);
                          if (patch.unit) show(r.id);
                        }}
                      />
                    </span>
                    <span role="cell" className="flex flex-col gap-1">
                      <span aria-hidden className="type-micro text-muted-foreground xl:hidden">
                        Step size
                      </span>
                      <NumberInput
                        label={`${r.symbol}: ${spec.stepName} size`}
                        step="any"
                        min={0}
                        value={r.pipSize}
                        invalid={field(r.id, "pipSize").length > 0}
                        describedBy={`instrument-${r.id}-issues`}
                        className="w-full font-mono xl:w-24"
                        onCommit={(v) => update(r.id, { pipSize: v }, `${r.symbol} ${spec.stepName} size ${v}.`)}
                      />
                    </span>
                    <span role="cell" className="col-span-2 flex flex-col gap-1 xl:col-span-1">
                      <span aria-hidden className="type-micro text-muted-foreground xl:hidden">
                        Value per step, per unit
                      </span>
                      <span className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                        <span className="min-w-32 flex-1">
                          <Pick
                            id={`pip-rule-${r.id}`}
                            label={`${r.symbol}: ${spec.stepName} value rule`}
                            value={r.pipValue.kind}
                            options={PIP_RULES}
                            onChange={(kind) => update(r.id, { pipValue: { ...r.pipValue, kind } }, `${r.symbol}: ${PIP_RULES.find((p) => p.value === kind)!.label.toLowerCase()}.`)}
                          />
                        </span>
                        <NumberInput
                          label={`${r.symbol}: ${spec.stepName} value per ${spec.unit}, ${currency}`}
                          step="any"
                          min={0}
                          value={r.pipValue.amount}
                          invalid={field(r.id, "pipValue").length > 0}
                          describedBy={`instrument-${r.id}-issues`}
                          className="w-24 shrink-0 font-mono"
                          onCommit={(v) => update(r.id, { pipValue: { ...r.pipValue, amount: v } }, `${r.symbol} ${spec.stepName} value ${v}.`)}
                        />
                      </span>
                    </span>
                    <span role="cell" className="col-span-2 flex items-center justify-end gap-1 sm:col-span-3 xl:col-span-1 in-data-[design=premium]:max-sm:gap-4 in-data-[design=premium]:sm:pointer-coarse:gap-5">
                      <Button variant="ghost" size="icon-sm" aria-label={`Move ${r.symbol} up`} disabled={i === 0} onClick={() => move(r.id, -1)}>
                        <ArrowUp aria-hidden strokeWidth={1.5} />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Move ${r.symbol} down`} disabled={i === active.length - 1} onClick={() => move(r.id, 1)}>
                        <ArrowDown aria-hidden strokeWidth={1.5} />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Archive ${r.symbol}`} onClick={() => archive(r, i)}>
                        <Archive aria-hidden strokeWidth={1.5} />
                      </Button>
                    </span>
                  </div>
                  <div role="row">
                    <div role="cell" aria-colspan={6} className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-muted-foreground"
                          aria-expanded={isOpen}
                          aria-controls={`instrument-spec-${r.id}`}
                          aria-disabled={specInvalid || undefined}
                          title={specInvalid ? "Fix the problem below to close" : undefined}
                          onClick={() => !specInvalid && toggle(r.id)}
                        >
                          <ChevronDown aria-hidden strokeWidth={1.5} className={isOpen ? "rotate-180" : undefined} /> Contract and costs
                        </Button>
                        {!isOpen ? <span className="type-label text-muted-foreground">{specSummary(r)}</span> : null}
                      </div>
                      {isOpen ? (
                        <SpecDetails
                          r={r}
                          update={(patch, label) => update(r.id, patch, label)}
                          field={(part) => field(r.id, part)}
                          showContractCheck={showContractCheck}
                        />
                      ) : null}
                      <Issues id={`instrument-${r.id}-issues`} messages={all} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="type-body text-muted-foreground">No instruments yet. Add what you trade, or start from a template above.</p>
        )}
        {archived.length ? (
          <div className="flex flex-col gap-2">
            <Button variant="ghost" size="sm" className="self-start text-muted-foreground" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
              {showArchived ? "Hide" : "Show"} archived ({archived.length})
            </Button>
            {showArchived ? (
              <ul className="flex flex-col">
                {archived.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                    <span className="type-body">
                      <span className="font-mono">{r.symbol}</span> <span className="text-muted-foreground">· {r.label}</span>
                    </span>
                    <Button variant="secondary" size="sm" onClick={() => update(r.id, { archived: false }, `${r.symbol} restored.`)}>
                      <RotateCcw aria-hidden strokeWidth={1.5} /> Restore
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
