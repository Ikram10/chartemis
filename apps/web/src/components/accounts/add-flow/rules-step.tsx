"use client";

import { systemBlueprint, TYPICAL_VALUES_LABEL } from "@chartemis/core";
import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { MoneyInput, Pick } from "@/components/settings/form-parts";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { rulesToForm } from "@/lib/accounts/blueprint-form";
import { limitInMoney } from "@/lib/accounts/challenge";
import {
  CURRENCY_SYMBOL,
  DAILY_LOSS_BASES,
  newDailyLoss,
  parseDecimal,
  RESET_ZONES,
  type AccountForm,
  type FirmLimitForm,
  type FirmRules,
  type FormIssue,
} from "@/lib/accounts/model";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/view-mode";
import { fieldId, FlowFrame } from "./frame";
import { ADVANCED_FIELDS, issuesFor, STEP_FIELDS, useChosenBlueprint, useFlow, useFlowStore } from "./store";

/** What turning a rule on starts with: the typical prop values (Q-A), labelled as such beside the rule. */
const TYPICAL = rulesToForm(systemBlueprint("prop_challenge").rules);
type TypicalKey = "dailyLoss" | "maxLoss" | "profitTarget" | "minTradingDays";
/** True while a rule still holds the typical value it was switched on with. */
const isTypical = (key: TypicalKey, value: unknown) => JSON.stringify(value) === JSON.stringify(TYPICAL[key]);

const shownText = (value: number, allowZero: boolean) => (Number.isFinite(value) && (value > 0 || (allowZero && value === 0)) ? String(value) : "");
const parsed = (text: string) => (text.trim() === "" ? NaN : parseDecimal(text));
const same = (a: number, b: number) => a === b || (Number.isNaN(a) && Number.isNaN(b));

/**
 * A number typed in place: kept as text while typing, so "5." can be finished, but always showing
 * the store's value when it changes from outside (a blueprint chosen again, a unit converted). A
 * cleared field is NaN, which the checks name; never a silent 0.
 */
function NumberInput({ id, value, onChange, label, width = "w-20", invalid, allowZero = false }: { id: string; value: number; onChange: (v: number) => void; label: string; width?: string; invalid?: boolean; allowZero?: boolean }) {
  const [text, setText] = useState(shownText(value, allowZero));
  const [seen, setSeen] = useState(value);
  // The value changed from outside: show it (React's "adjust state on a prop change" pattern).
  if (!same(seen, value)) {
    setSeen(value);
    if (!same(parsed(text), value)) setText(shownText(value, allowZero));
  }
  return (
    <Input
      id={id}
      aria-label={label}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parsed(e.target.value);
        const next = Number.isFinite(n) ? n : NaN;
        setSeen(next);
        onChange(next);
      }}
      aria-invalid={invalid || undefined}
      className={cn("inline-flex h-9 tabular-nums", width)}
    />
  );
}

/** A rule written as a sentence, with its own switch. Off, the sentence is muted and its values hidden. */
function Sentence({ id, label, on, onToggle, children, issues, note }: { id: string; label: string; on: boolean; onToggle: (on: boolean) => void; children: ReactNode; issues: FormIssue[]; note?: ReactNode }) {
  const issueId = `${id}-issue`;
  return (
    <li className="flex flex-col gap-1.5 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-3">
        <Switch id={`${id}-on`} checked={on} onCheckedChange={onToggle} aria-label={label} aria-describedby={issues.length ? issueId : undefined} className="mt-2" />
        <div className={cn("type-body flex flex-1 flex-col gap-2", !on && "pt-1.5 text-muted-foreground")}>{on ? children : <label htmlFor={`${id}-on`}>{label}</label>}</div>
      </div>
      {on && issues.length ? (
        <p id={issueId} className="type-label pl-12 text-ochre">
          {issues.map((i) => (i.level === "warning" ? `Check: ${i.message}` : i.message)).join(" ")}
        </p>
      ) : null}
      {on && note ? <p className="type-label pl-12 text-muted-foreground">{note}</p> : null}
    </li>
  );
}

/** One line of a sentence: words and inline controls, wrapping as a line of text does. */
const Line = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">{children}</div>;

/**
 * A limit as a value and a unit picker, with its size in money beside a %. Switching the unit
 * converts the value through the base balance (5% of $100,000 becomes $5,000), never a silent "$5".
 */
function LimitInput({ id, limit, onChange, base, symbol, label, invalid }: { id: string; limit: FirmLimitForm; onChange: (l: FirmLimitForm) => void; base: number; symbol: string; label: string; invalid: boolean }) {
  const convert = (mode: FirmLimitForm["mode"]) => {
    if (mode === limit.mode) return;
    const ok = base > 0 && Number.isFinite(limit.value) && limit.value > 0;
    if (!ok) return onChange({ mode, value: NaN });
    const value = mode === "amount" ? Math.round(limitInMoney(limit, base) * 100) / 100 : Math.round((limit.value / base) * 10_000) / 100;
    onChange({ mode, value });
  };
  return (
    <>
      <NumberInput id={id} label={label} value={limit.value} onChange={(value) => onChange({ ...limit, value })} invalid={invalid} width={limit.mode === "amount" ? "w-28" : "w-20"} />
      <span className="w-20">
        <Pick id={`${id}-unit`} label={`${label}, unit`} value={limit.mode} options={[{ value: "pct", label: "%" }, { value: "amount", label: symbol }]} onChange={convert} />
      </span>
      {limit.mode === "pct" && base > 0 && limit.value > 0 && limit.value <= 100 ? (
        <span className="type-label tabular-nums text-muted-foreground">({formatMoney(limitInMoney(limit, base), symbol, { signed: false })})</span>
      ) : null}
    </>
  );
}

const MAX_KINDS = [
  { value: "static", label: "stays fixed" },
  { value: "highest_balance", label: "trails the highest balance" },
  { value: "highest_equity", label: "trails the highest equity" },
] as const;

/** Step 3: the firm's rules as sentences, the breakeven band, and the advanced fields behind a link. */
export function RulesStep() {
  const store = useFlowStore();
  const form = useFlow((s) => s.form);
  const checked = useFlow((s) => !!s.checked.rules);
  const advanced = useFlow((s) => s.advancedOpen);
  const baseResets = useFlow((s) => s.baseResets);
  const blueprint = useChosenBlueprint();
  const advancedId = useId();
  // A rule switched off and on again comes back with what you had typed.
  const lastRules = useRef<FirmRules>({});
  const server = useFlow((s) => s.serverIssue);
  const copied = useFlow((s) => s.copiedRules);
  const issues = [...issuesFor(form, "rules"), ...(server && STEP_FIELDS.rules.includes(server.field) ? [server] : [])];
  const shown = (field: string) => (checked ? issues.filter((i) => i.field === field) : issues.filter((i) => i.field === field && i.level === "warning"));
  const behindAdvanced = issues.filter((i) => ADVANCED_FIELDS.includes(i.field) && (checked || i.level === "warning")).length;
  const symbol = CURRENCY_SYMBOL[form.currency];
  const base = form.baseBalance > 0 ? form.baseBalance : form.initialBalance;
  const r = form.rules;
  const setRules = (patch: Partial<FirmRules>) => store.getState().update((f: AccountForm) => ({ ...f, rules: { ...f.rules, ...patch } }));
  const drop = (key: keyof FirmRules) =>
    store.getState().update((f: AccountForm) => {
      const rest = { ...f.rules };
      lastRules.current = { ...lastRules.current, [key]: rest[key] };
      delete rest[key];
      return { ...f, rules: rest };
    });
  const turnOn = <K extends keyof FirmRules>(key: K, fallback: FirmRules[K]) => setRules({ [key]: lastRules.current[key] ?? fallback } as Partial<FirmRules>);
  const zones = !r.dailyLoss || (RESET_ZONES as readonly string[]).includes(r.dailyLoss.resetZone) ? RESET_ZONES : [r.dailyLoss.resetZone, ...RESET_ZONES];
  const typicalNote = blueprint?.typical ? TYPICAL_VALUES_LABEL : null;
  /** Beside a rule switched on with a typical value, when the card's header doesn't already say so (Q-A). */
  // Never on a rule copied from the account being promoted: those are the user's own (UX review).
  const noteFor = (key: TypicalKey) => (!typicalNote && !copied.includes(key) && isTypical(key, r[key]) ? TYPICAL_VALUES_LABEL : undefined);
  const errorIn = (field: string) => shown(field).some((i) => i.level === "error");

  return (
    <FlowFrame step="rules">
      <section aria-labelledby="firm-rules" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <h3 id="firm-rules" className="type-card-title">
            The firm&apos;s rules
          </h3>
          <p className="type-label text-muted-foreground">{typicalNote ?? "Turn on the limits your firm sets. A rule that is off is never checked."}</p>
        </div>
        <ul className="flex flex-col gap-3">
          <Sentence
            id={fieldId("dailyLoss")}
            label="A daily loss limit"
            on={!!r.dailyLoss}
            onToggle={(on) => (on ? turnOn("dailyLoss", TYPICAL.dailyLoss ?? newDailyLoss()) : drop("dailyLoss"))}
            issues={[...shown("dailyLoss"), ...shown("dailyReset"), ...shown("dailyZone")]}
            note={noteFor("dailyLoss")}
          >
            {r.dailyLoss ? (
              <>
                <Line>
                  <span>Lose no more than</span>
                  <LimitInput id={fieldId("dailyLoss")} label="Daily loss" limit={r.dailyLoss} onChange={(l) => setRules({ dailyLoss: { ...r.dailyLoss!, ...l } })} base={base} symbol={symbol} invalid={errorIn("dailyLoss")} />
                  <span>in a day, counted from the</span>
                  <span className="min-w-52">
                    <Pick id={`${fieldId("dailyLoss")}-basis`} label="Counted from" value={r.dailyLoss.basis} options={DAILY_LOSS_BASES.map((b) => ({ value: b.value, label: b.label.toLowerCase() }))} onChange={(basis) => setRules({ dailyLoss: { ...r.dailyLoss!, basis } })} />
                  </span>
                </Line>
                <Line>
                  <span>The firm&apos;s day starts at</span>
                  <Input id={fieldId("dailyReset")} aria-label="Day starts at" type="time" value={r.dailyLoss.resetTime} onChange={(e) => setRules({ dailyLoss: { ...r.dailyLoss!, resetTime: e.target.value } })} className="inline-flex h-9 w-28 tabular-nums" />
                  <span className="min-w-44">
                    <Pick id={fieldId("dailyZone")} label="Time zone" value={r.dailyLoss.resetZone} options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))} onChange={(resetZone) => setRules({ dailyLoss: { ...r.dailyLoss!, resetZone } })} />
                  </span>
                </Line>
              </>
            ) : null}
          </Sentence>

          <Sentence
            id={fieldId("maxLoss")}
            label="A max loss limit"
            on={!!r.maxLoss}
            onToggle={(on) => (on ? turnOn("maxLoss", TYPICAL.maxLoss ?? { mode: "pct", value: NaN, kind: "static" }) : drop("maxLoss"))}
            issues={[...shown("maxLoss"), ...shown("maxLossTrail")]}
            note={noteFor("maxLoss")}
          >
            {r.maxLoss ? (
              <Line>
                <span>Never lose more than</span>
                <LimitInput id={fieldId("maxLoss")} label="Max loss" limit={r.maxLoss} onChange={(l) => setRules({ maxLoss: { ...r.maxLoss!, ...l } })} base={base} symbol={symbol} invalid={errorIn("maxLoss")} />
                <span>in all; the floor</span>
                <span className="min-w-56">
                  <Pick
                    id={fieldId("maxLossTrail")}
                    label="Fixed or trailing"
                    value={r.maxLoss.kind === "static" ? "static" : (r.maxLoss.trailingBase ?? "highest_balance")}
                    options={MAX_KINDS.map((k) => ({ value: k.value, label: k.label }))}
                    onChange={(v) =>
                      setRules({ maxLoss: v === "static" ? { mode: r.maxLoss!.mode, value: r.maxLoss!.value, kind: "static" } : { mode: r.maxLoss!.mode, value: r.maxLoss!.value, kind: "trailing", trailingBase: v } })
                    }
                  />
                </span>
              </Line>
            ) : null}
          </Sentence>

          <Sentence
            id={fieldId("profitTarget")}
            label="A profit target"
            on={!!r.profitTarget}
            onToggle={(on) => (on ? turnOn("profitTarget", TYPICAL.profitTarget ?? { mode: "pct", value: NaN }) : drop("profitTarget"))}
            issues={shown("profitTarget")}
            note={noteFor("profitTarget")}
          >
            {r.profitTarget ? (
              <Line>
                <span>Reach</span>
                <LimitInput id={fieldId("profitTarget")} label="Profit target" limit={r.profitTarget} onChange={(l) => setRules({ profitTarget: l })} base={base} symbol={symbol} invalid={errorIn("profitTarget")} />
                <span>profit to pass</span>
              </Line>
            ) : null}
          </Sentence>

          <Sentence
            id={fieldId("minTradingDays")}
            label="A minimum number of trading days"
            on={r.minTradingDays !== undefined}
            onToggle={(on) => (on ? turnOn("minTradingDays", TYPICAL.minTradingDays ?? 1) : drop("minTradingDays"))}
            issues={shown("minTradingDays")}
            note={noteFor("minTradingDays")}
          >
            {r.minTradingDays !== undefined ? (
              <Line>
                <span>Trade on at least</span>
                <NumberInput id={fieldId("minTradingDays")} label="Minimum trading days" width="w-16" value={r.minTradingDays} onChange={(n) => setRules({ minTradingDays: n })} invalid={shown("minTradingDays").length > 0} />
                <span>days</span>
              </Line>
            ) : null}
          </Sentence>

          <Sentence id={fieldId("weeklyTarget")} label="A weekly target" on={!!r.weeklyTarget} onToggle={(on) => (on ? turnOn("weeklyTarget", { mode: "pct", value: NaN }) : drop("weeklyTarget"))} issues={shown("weeklyTarget")}>
            {r.weeklyTarget ? (
              <Line>
                <span>Aim for</span>
                <LimitInput id={fieldId("weeklyTarget")} label="Weekly target" limit={r.weeklyTarget} onChange={(l) => setRules({ weeklyTarget: l })} base={base} symbol={symbol} invalid={errorIn("weeklyTarget")} />
                <span>a week</span>
              </Line>
            ) : null}
          </Sentence>

          <Sentence id={fieldId("monthlyTarget")} label="A monthly target" on={!!r.monthlyTarget} onToggle={(on) => (on ? turnOn("monthlyTarget", { mode: "pct", value: NaN }) : drop("monthlyTarget"))} issues={shown("monthlyTarget")}>
            {r.monthlyTarget ? (
              <Line>
                <span>Aim for</span>
                <LimitInput id={fieldId("monthlyTarget")} label="Monthly target" limit={r.monthlyTarget} onChange={(l) => setRules({ monthlyTarget: l })} base={base} symbol={symbol} invalid={errorIn("monthlyTarget")} />
                <span>a month</span>
              </Line>
            ) : null}
          </Sentence>
        </ul>
      </section>

      <section aria-labelledby="breakeven-band" className="card-surface flex flex-col gap-3 p-5">
        <h3 id="breakeven-band" className="type-card-title">
          Breakeven
        </h3>
        <div className="type-body flex flex-wrap items-center gap-1.5">
          <span>A trade within ±</span>
          <NumberInput id={fieldId("breakevenR")} label="Breakeven band, R" width="w-20" allowZero value={form.breakevenR} onChange={(breakevenR) => store.getState().update((f) => ({ ...f, breakevenR }))} invalid={shown("breakevenR").length > 0} />
          <span>R counts as breakeven. You can change it later on Trading.</span>
        </div>
        {shown("breakevenR").length ? <p className="type-label text-ochre">{shown("breakevenR")[0]!.message}</p> : null}
      </section>

      <section className="flex flex-col gap-3">
        <button
          type="button"
          aria-expanded={advanced}
          aria-controls={advancedId}
          onClick={() => store.getState().setAdvanced(!advanced)}
          className="type-body inline-flex items-center gap-1 self-start rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {advanced ? "Hide advanced" : "Show advanced"}
          {!advanced && behindAdvanced ? <span className="text-ochre no-underline">· {behindAdvanced} to check</span> : null}
          <ChevronDown aria-hidden strokeWidth={1.5} className={cn("size-4 transition-transform", advanced && "rotate-180")} />
        </button>
        {advanced ? (
          <div id={advancedId} className="card-surface grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={fieldId("baseBalance")} className="type-label text-muted-foreground">
                Base balance
              </label>
              <MoneyInput
                key={`base-${form.currency}-${baseResets}`}
                id={fieldId("baseBalance")}
                value={form.baseBalance || null}
                symbol={symbol}
                revealed
                onChange={(v) => store.getState().setBase(Number.isFinite(v) ? v : 0)}
                aria-describedby={`${fieldId("baseBalance")}-hint`}
                aria-invalid={errorIn("baseBalance") || undefined}
              />
              <span id={`${fieldId("baseBalance")}-hint`} className={cn("type-label", shown("baseBalance").length ? "text-ochre" : "text-muted-foreground")}>
                {shown("baseBalance")[0]?.message ?? "What every % limit is a % of. A scaling plan raises it; it starts at the size."}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={fieldId("source")} className="type-label text-muted-foreground">
                Where these rules come from
              </label>
              <Input id={fieldId("source")} value={r.source ?? ""} placeholder="For example: the firm's FAQ, 26 Nov" onChange={(e) => (e.target.value ? setRules({ source: e.target.value }) : drop("source"))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={fieldId("payoutDates")} className="type-label text-muted-foreground">
                Payout dates
              </label>
              <Input id={fieldId("payoutDates")} value={r.payoutDates ?? ""} placeholder="For example: every 14 days" onChange={(e) => (e.target.value ? setRules({ payoutDates: e.target.value }) : drop("payoutDates"))} />
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Switch id={fieldId("news")} checked={form.enforceNewsLockout} onCheckedChange={(on) => store.getState().update((f) => ({ ...f, enforceNewsLockout: on }))} />
              <label htmlFor={fieldId("news")} className="type-body">
                The firm restricts trading around news
              </label>
            </div>
          </div>
        ) : null}
      </section>
    </FlowFrame>
  );
}
