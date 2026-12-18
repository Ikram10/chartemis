"use client";

import { ACCOUNT_SIZES } from "@chartemis/core";
import { Field, MoneyInput, Pick } from "@/components/settings/form-parts";
import { Input } from "@/components/ui/input";
import { CURRENCIES, CURRENCY_SYMBOL, type Currency, type FormIssue } from "@/lib/accounts/model";
import { cn } from "@/lib/utils";
import { fieldId, FlowFrame } from "./frame";
import { issuesFor, useChosenBlueprint, useFlow, useFlowStore } from "./store";

const sizeLabel = (n: number) => `${n / 1000}k`;

/** Step 2: what the account is called, who it's with, its currency, size and start date. */
export function SizeStep() {
  const store = useFlowStore();
  const form = useFlow((s) => s.form);
  const types = useFlow((s) => s.types);
  const checked = useFlow((s) => !!s.checked.size);
  const mode = useFlow((s) => s.mode);
  const blueprint = useChosenBlueprint();
  const server = useFlow((s) => s.serverIssue);
  const issues = [...(checked ? issuesFor(form, "size") : []), ...(server ? [server] : [])];
  const issue = (field: string): FormIssue | undefined => issues.find((i) => i.field === field);
  const update = store.getState().update;
  const symbol = CURRENCY_SYMBOL[form.currency];
  const custom = form.initialBalance > 0 && !ACCOUNT_SIZES.includes(form.initialBalance);
  const chipPicks = useFlow((s) => s.chipPicks);

  return (
    <FlowFrame step="size">
      <section aria-labelledby="size-basics" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-col gap-1">
          <h3 id="size-basics" className="type-card-title">
            The account
          </h3>
          {blueprint ? <p className="type-label text-muted-foreground">From {blueprint.label}. Everything here is yours to change.</p> : null}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={fieldId("name")} label="Name" issue={issue("name")} required hint="For example: 100k Challenge · Phase 1">
            <Input id={fieldId("name")} value={form.name} onChange={(e) => update((f) => ({ ...f, name: e.target.value }))} autoComplete="off" />
          </Field>
          <Field id={fieldId("firm")} label="Firm or broker" issue={issue("firm")} hint="Optional">
            <Input id={fieldId("firm")} value={form.firm} onChange={(e) => update((f) => ({ ...f, firm: e.target.value }))} autoComplete="off" />
          </Field>
          <Field id={fieldId("type")} label="Account type" issue={issue("type")} required>
            <Pick id={fieldId("type")} value={form.typeId} options={types.map((t) => ({ value: t.id, label: t.name }))} onChange={(typeId) => update((f) => ({ ...f, typeId }))} />
          </Field>
          {mode === "promote" ? (
            <div className="flex flex-col gap-1.5">
              <span className="type-label text-muted-foreground">Currency</span>
              <span className="type-body h-9 content-center">{form.currency} · kept from the account</span>
            </div>
          ) : (
            <Field id={fieldId("currency")} label="Currency" hint="Set once, when the account is added.">
              <Pick id={fieldId("currency")} value={form.currency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} onChange={(currency: Currency) => update((f) => ({ ...f, currency }))} />
            </Field>
          )}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="type-label mb-2 text-muted-foreground">
            Size <span aria-hidden>*</span>
          </legend>
          <div role="group" aria-label="Account size" className="flex flex-wrap gap-2">
            {ACCOUNT_SIZES.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={form.initialBalance === n}
                onClick={() => store.getState().setSize(n, true)}
                className={cn(
                  "type-body h-9 rounded-md border px-3 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11",
                  form.initialBalance === n ? "border-foreground bg-raised font-medium text-foreground" : "border-[var(--control-border)] text-muted-foreground hover:text-foreground",
                )}
              >
                {sizeLabel(n)}
              </button>
            ))}
          </div>
          <Field id={fieldId("initialBalance")} label="Or type the starting balance" issue={issue("initialBalance")} className="max-w-xs" hint={custom ? "A size of your own." : undefined}>
            <MoneyInput
              key={`${form.currency}-${chipPicks}`}
              id={fieldId("initialBalance")}
              value={form.initialBalance || null}
              symbol={symbol}
              revealed
              onChange={(v) => store.getState().setSize(Number.isFinite(v) ? v : 0)}
            />
          </Field>
        </fieldset>

        <Field id={fieldId("startDate")} label="Starts on" issue={issue("startDate")} required className="max-w-xs">
          <Input id={fieldId("startDate")} type="date" value={form.startDate} onChange={(e) => update((f) => ({ ...f, startDate: e.target.value }))} />
        </Field>
      </section>
    </FlowFrame>
  );
}
