"use client";

import { type Instrument, type PipValueRule } from "@chartemis/core";
import { Archive, ArrowDown, ArrowUp, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { focusSoon } from "@/components/editing/editing";
import { uid } from "@/components/models-next/store";
import { Pick } from "@/components/settings/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Issues, NumberInput, SaveBar } from "./parts";
import { issueFor, useIssues, useSettings, type InstrumentRow } from "./store";

const CLASSES: readonly { value: Instrument["assetClass"]; label: string }[] = [
  { value: "forex", label: "Forex" },
  { value: "index", label: "Index" },
  { value: "commodity", label: "Commodity" },
  { value: "crypto", label: "Crypto" },
  { value: "other", label: "Other" },
];
const PIP_RULES: readonly { value: PipValueRule["kind"]; label: string }[] = [
  { value: "fixed", label: "Fixed per lot" },
  { value: "quoteDivided", label: "Divided by the price" },
];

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

const GRID = "grid grid-cols-[7rem_minmax(8rem,1fr)_7rem_6.5rem_minmax(14rem,1.2fr)_6.5rem] items-center gap-2";

/** Instruments (3R-ii-a): what you trade, each with its pip size and pip value, so pips and lots come from your list. */
export function InstrumentsSettingsPage() {
  const rows = useSettings((s) => s.instruments);
  const template = useSettings((s) => s.template);
  const changeInstruments = useSettings((s) => s.changeInstruments);
  const issues = useIssues().instruments;
  const [showArchived, setShowArchived] = useState(false);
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
  /** A new instrument starts like your first one (or the template's), to be edited; never a built-in rule. */
  const add = () => {
    const taken = new Set(rows.map((r) => r.symbol.toUpperCase()));
    let symbol = "NEW";
    for (let n = 2; taken.has(symbol); n++) symbol = `NEW${n}`;
    const like = active[0] ?? template?.instruments[0];
    const id = uid();
    changeInstruments(
      (list) => [
        ...list,
        { id, symbol, label: "New instrument", assetClass: like?.assetClass ?? "other", pipSize: like?.pipSize ?? 1, pipValue: like?.pipValue ?? { kind: "fixed", amount: 1 }, archived: false },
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
        <p className="type-label max-w-[72ch] text-muted-foreground">
          The pip size is the price move of one pip (0.0001 for most currency pairs). The pip value is per standard lot, in your account&apos;s currency: a fixed amount, or an amount divided by
          the price, for a pair whose first currency is your account&apos;s (USD/CAD on a USD account).
        </p>
        <Issues id="instruments-issues" messages={issueFor(issues, "instruments")} />
        {active.length ? (
          <div role="table" aria-label="Your instruments" className="flex flex-col">
            <div role="row" className={`${GRID} border-b border-border pb-2 type-label text-muted-foreground`}>
              <span role="columnheader">Symbol</span>
              <span role="columnheader">Name</span>
              <span role="columnheader">Asset class</span>
              <span role="columnheader">Pip size</span>
              <span role="columnheader">Pip value per lot</span>
              <span role="columnheader" className="sr-only">
                Order and archive
              </span>
            </div>
            {active.map((r, i) => {
              const all = [...field(r.id, "symbol"), ...field(r.id, "label"), ...field(r.id, "pipSize"), ...field(r.id, "pipValue")];
              return (
                <div role="row" key={r.id} className="flex flex-col gap-1 border-b border-border py-2 last:border-b-0">
                  <div className={GRID}>
                    <span role="cell">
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
                    <span role="cell">
                      <TextCell value={r.label} label={`Name: ${r.label}`} invalid={field(r.id, "label").length > 0} onCommit={(v) => update(r.id, { label: v }, `Renamed to ${v}.`)} />
                    </span>
                    <span role="cell">
                      <Pick id={`class-${r.id}`} label={`${r.symbol}: asset class`} value={r.assetClass} options={CLASSES} onChange={(v) => update(r.id, { assetClass: v }, `${r.symbol}: ${v}.`)} />
                    </span>
                    <span role="cell">
                      <NumberInput
                        label={`${r.symbol}: pip size`}
                        step={0.0001}
                        min={0}
                        value={r.pipSize}
                        invalid={field(r.id, "pipSize").length > 0}
                        describedBy={`instrument-${r.id}-issues`}
                        className="w-24 font-mono"
                        onCommit={(v) => update(r.id, { pipSize: v }, `${r.symbol} pip size ${v}.`)}
                      />
                    </span>
                    <span role="cell" className="flex items-center gap-2">
                      <span className="min-w-0 flex-1">
                        <Pick
                          id={`pip-rule-${r.id}`}
                          label={`${r.symbol}: pip value rule`}
                          value={r.pipValue.kind}
                          options={PIP_RULES}
                          onChange={(kind) => update(r.id, { pipValue: { kind, amount: r.pipValue.amount } }, `${r.symbol}: ${PIP_RULES.find((p) => p.value === kind)!.label.toLowerCase()}.`)}
                        />
                      </span>
                      <NumberInput
                        label={`${r.symbol}: pip value amount, account currency`}
                        step={0.5}
                        min={0}
                        value={r.pipValue.amount}
                        invalid={field(r.id, "pipValue").length > 0}
                        describedBy={`instrument-${r.id}-issues`}
                        onCommit={(v) => update(r.id, { pipValue: { ...r.pipValue, amount: v } }, `${r.symbol} pip value ${v}.`)}
                      />
                    </span>
                    <span role="cell" className="flex items-center justify-end gap-1">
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
                  <Issues id={`instrument-${r.id}-issues`} messages={all} />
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
