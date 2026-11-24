"use client";

import { DEFAULT_BREAKEVEN_R } from "@chartemis/core";
import { Check } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/accounts/actions";
import { callAction } from "@/lib/accounts/call-action";
import { parseDecimal, type FormIssue } from "@/lib/accounts/model";
import { cn } from "@/lib/utils";
import { Field, LAB_NOTE } from "./form-parts";

const MARKETS = ["Forex", "Stocks", "Futures", "Options", "Crypto"] as const;

export interface BreakevenAccount {
  readonly id: string;
  readonly name: string;
  readonly breakevenR: number;
}

const isValid = (text: string) => {
  const value = parseDecimal(text);
  return value >= 0 && value <= 1 && Number(value.toFixed(3)) === value;
};

/** Trading (`30e0efbd`): one card. Forex only for now; breakeven in R, not $ or % (design-direction §2.11). */
export function TradingSettingsView({ accounts, onSave }: { accounts: readonly BreakevenAccount[]; onSave?: (rows: { id: string; breakevenR: number }[]) => Promise<ActionResult> }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(accounts.map((a) => [a.id, String(a.breakevenR)])));
  const [checked, setChecked] = useState(false);
  const [status, setStatus] = useState<{ text: string; problem: boolean } | null>(null);
  const [saving, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const issue = (id: string): FormIssue | undefined => (checked && !isValid(values[id] ?? "") ? { field: id, level: "error", message: "Enter a value from 0 to 1R, with at most 3 decimals." } : undefined);

  return (
    <form
      ref={formRef}
      aria-label="Trading settings"
      className="card-surface flex flex-col gap-5 p-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setChecked(true);
        setStatus(null);
        if (accounts.some((a) => !isValid(values[a.id] ?? ""))) {
          setStatus({ text: "Check the highlighted value.", problem: true });
          return void requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
        }
        if (!onSave) return;
        start(async () => {
          const result = await callAction(() => onSave(accounts.map((a) => ({ id: a.id, breakevenR: parseDecimal(values[a.id] ?? "") }))));
          setStatus(result.ok ? { text: "Saved.", problem: false } : { text: result.message, problem: true });
        });
      }}
    >
      <div className="flex flex-col gap-3">
        <h2 className="type-card-title">Markets</h2>
        <ul className="flex flex-wrap items-center gap-2">
          {MARKETS.map((m) =>
            m === "Forex" ? (
              <li key={m}>
                <span className="type-body inline-flex h-9 items-center gap-1.5 rounded-full border border-(--control-border) bg-raised px-4 font-medium">
                  <Check aria-hidden strokeWidth={2} className="size-4" />
                  {m}
                  <span className="sr-only">, selected</span>
                </span>
              </li>
            ) : (
              <li key={m} className="type-body inline-flex h-9 items-center rounded-full px-3 text-muted-foreground">
                {m}
              </li>
            ),
          )}
          <li className="type-label text-muted-foreground">Forex only for now.</li>
        </ul>
      </div>
      <hr className="border-border" />
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="type-card-title">Breakeven threshold</h2>
          <p className="type-body text-muted-foreground">A trade whose net result is within this many R of zero counts as breakeven. In R, so it scales with each trade&apos;s risk.</p>
        </div>
        {accounts.length === 0 ? (
          <p className="type-body text-muted-foreground">Add an account to set its threshold.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {accounts.map((a) => (
                <Field key={a.id} id={`be-${a.id}`} label={`${a.name} (±R)`} hint="Default ±0.1R, boundary included." issue={issue(a.id)}>
                  <Input
                    id={`be-${a.id}`}
                    inputMode="decimal"
                    value={values[a.id] ?? ""}
                    onChange={(e) => {
                      setValues((v) => ({ ...v, [a.id]: e.target.value }));
                      setStatus(null);
                    }}
                    className="h-9 tabular-nums"
                  />
                </Field>
              ))}
            </div>
            <Button
              variant="outline"
              type="button"
              className="self-start"
              onClick={() => {
                setValues(Object.fromEntries(accounts.map((a) => [a.id, String(DEFAULT_BREAKEVEN_R)])));
                setStatus(null);
              }}
            >
              Reset to ±0.1R
            </Button>
            <hr className="border-border" />
            <div className="flex flex-wrap items-center justify-end gap-3">
              <span role="status" className={cn("type-label", status?.problem ? "text-ochre" : "text-muted-foreground")}>
                {saving ? "Saving…" : (status?.text ?? (onSave ? "" : LAB_NOTE))}
              </span>
              <Button type="submit" disabled={saving}>
                Save
              </Button>
            </div>
          </>
        )}
      </div>
    </form>
  );
}
