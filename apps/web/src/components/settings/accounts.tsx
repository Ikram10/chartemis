"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  ACCOUNT_TYPES,
  ACCOUNTS,
  currentBalance,
  PERSONAL_RULES,
  validateAccount,
  type AccountForm as Account,
  type FirmRules,
  type FormIssue,
  type LimitMode,
} from "@/lab/settings-data";
import { Field, invalidClass, Money, Pick, Section } from "./form-parts";

const dateLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function limitText(l: { mode: LimitMode; value: number } | undefined) {
  if (!l) return "Not set";
  return l.mode === "pct" ? `${l.value}%` : `$${l.value.toLocaleString("en-US")}`;
}

/** Your own rules from risk_management: shown apart from any firm's rules, for every account. */
export function PersonalRules() {
  return (
    <Section id="personal-rules" title="Your rules (all accounts)" description="From your risk management rules. They apply to every account and are not edited here.">
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
        {PERSONAL_RULES.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3 border-t border-border pt-2">
            <dt className="type-body text-muted-foreground">{r.label}</dt>
            <dd>
              <Tooltip>
                <TooltipTrigger className="rounded-sm font-medium tabular-nums underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">{r.value}</TooltipTrigger>
                <TooltipContent>Source: {r.src}</TooltipContent>
              </Tooltip>
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/** Accounts list (design-direction §2.11): any prop firm, added by you. */
export function AccountsList() {
  return (
    <>
      <Section
        id="accounts-list"
        title="Accounts"
        description="Add an account for any prop firm or broker, with that firm's own rules."
        action={
          <Link href="/lab/settings/accounts/add" className={buttonVariants()}>
            <Plus aria-hidden strokeWidth={1.5} />
            Add account
          </Link>
        }
      >
        <Table>
          <caption className="sr-only">Your accounts</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Account</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Firm</TableHead>
              <TableHead className="text-right">Initial</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ACCOUNTS.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Link href={`/lab/settings/accounts/${a.id}`} className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {a.name}
                  </Link>
                  <p className="type-label text-muted-foreground">
                    {a.currency} · since {dateLabel(a.startDate)}
                  </p>
                </TableCell>
                <TableCell>{a.type}</TableCell>
                <TableCell>{a.firm || "—"}</TableCell>
                <TableCell className="text-right">
                  <Money usd={a.initialBalance} />
                </TableCell>
                <TableCell className="text-right">
                  <Money usd={currentBalance(a)} />
                </TableCell>
                <TableCell className="capitalize">{a.status}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {ACCOUNTS.map((a) => (
          <dl key={a.id} aria-label={`${a.name} firm rules`} className="type-label grid grid-cols-2 gap-2 text-muted-foreground sm:grid-cols-4">
              <div>
                <dt>Daily loss</dt>
                <dd className="text-foreground tabular-nums">{limitText(a.rules.dailyLoss)}</dd>
              </div>
              <div>
                <dt>Max loss</dt>
                <dd className="text-foreground tabular-nums">{a.rules.maxLoss ? `${limitText(a.rules.maxLoss)} ${a.rules.maxLoss.kind}` : "Not set"}</dd>
              </div>
              <div>
                <dt>Profit target</dt>
                <dd className="text-foreground tabular-nums">{limitText(a.rules.profitTarget)}</dd>
              </div>
              <div>
                <dt>Min trading days</dt>
                <dd className="text-foreground tabular-nums">{a.rules.minTradingDays ?? "Not set"}</dd>
              </div>
          </dl>
        ))}
        <p className="type-label text-muted-foreground">FTMO 100k figures: {ACCOUNTS[0]!.rules.source}. They are the firm&apos;s limits, not your playbook rules.</p>
      </Section>
      <PersonalRules />
    </>
  );
}

/* ----------------------------------------------------------------- the form ----------------------------------------------------------------- */

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const MODES = [
  { value: "pct", label: "% of balance" },
  { value: "usd", label: "$ amount" },
] as const;

type LimitKey = "dailyLoss" | "maxLoss" | "profitTarget" | "weeklyTarget" | "monthlyTarget";

function LimitRow({
  id,
  label,
  limit,
  issue,
  onToggle,
  onChange,
  children,
}: {
  id: string;
  label: string;
  limit: { mode: LimitMode; value: number } | undefined;
  issue?: FormIssue;
  onToggle: (on: boolean) => void;
  onChange: (next: { mode: LimitMode; value: number }) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-3">
        <span className="type-body font-medium">{label}</span>
        <label className="type-label flex items-center gap-2 text-muted-foreground">
          {limit ? "On" : "Off"}
          <Switch checked={!!limit} onCheckedChange={onToggle} aria-label={`${label} rule`} />
        </label>
      </div>
      {limit ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field id={`${id}-mode`} label="Measured as">
            <Pick id={`${id}-mode`} value={limit.mode} options={MODES} onChange={(mode) => onChange({ ...limit, mode })} />
          </Field>
          <Field id={`${id}-value`} label={limit.mode === "pct" ? "Value (%)" : "Value ($)"} issue={issue}>
            <Input
              id={`${id}-value`}
              inputMode="decimal"
              defaultValue={Number.isNaN(limit.value) ? "" : String(limit.value)}
              onChange={(e) => onChange({ ...limit, value: num(e.target.value) })}
              aria-invalid={issue?.level === "error" || undefined}
              aria-describedby={issue ? `${id}-value-issue` : undefined}
              className={cn("h-9 tabular-nums", invalidClass)}
            />
          </Field>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Add or edit an account with its firm's rules (Ikram, 21 Nov 2026: any prop firm). The rules are
 * the account's own data, shaped like `account_rules`; each one is optional. Saving arrives with
 * accounts (Phase 2): "Check and save" shows what would be saved or what to fix.
 */
export function AccountFormView({ initial }: { initial: Account }) {
  const [form, setForm] = useState<Account>(initial);
  const [checked, setChecked] = useState(false);
  const issues = validateAccount(form);
  const issueFor = (field: string) => (checked ? issues.find((i) => i.field === field) : undefined);
  const set = (patch: Partial<Account>) => setForm((f) => ({ ...f, ...patch }));
  const setRule = <K extends keyof FirmRules>(key: K, value: FirmRules[K] | undefined) =>
    setForm((f) => {
      const rules = { ...f.rules } as Record<string, unknown>;
      if (value === undefined) delete rules[key];
      else rules[key] = value;
      return { ...f, rules: rules as FirmRules };
    });
  const toggleLimit = (key: LimitKey, on: boolean) => {
    if (!on) return setRule(key, undefined);
    if (key === "dailyLoss") return setRule(key, { mode: "pct", value: NaN, base: "initial-balance", resetTime: "00:00", resetZone: "Europe/London" });
    if (key === "maxLoss") return setRule(key, { mode: "pct", value: NaN, kind: "static" });
    setRule(key, { mode: "pct", value: NaN });
  };
  const errors = issues.filter((i) => i.level === "error");
  const r = form.rules;

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setChecked(true);
      }}
    >
      <Section id="account-details" title="Account" description="Any prop firm, broker or personal account.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="acc-name" label="Name" issue={issueFor("name")}>
            <Input id="acc-name" defaultValue={form.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!issueFor("name") || undefined} className={cn("h-9", invalidClass)} />
          </Field>
          <Field id="acc-firm" label="Firm" hint="Leave empty for a personal account.">
            <Input id="acc-firm" defaultValue={form.firm} onChange={(e) => set({ firm: e.target.value })} className="h-9" />
          </Field>
          <Field id="acc-type" label="Type" hint="Add your own types in Phase 2.">
            <Pick id="acc-type" value={form.type as (typeof ACCOUNT_TYPES)[number]} options={ACCOUNT_TYPES.map((t) => ({ value: t, label: t }))} onChange={(type) => set({ type })} />
          </Field>
          <Field id="acc-stage" label="Stage" hint="For example Challenge, Verification, Funded.">
            <Input id="acc-stage" defaultValue={form.stage} onChange={(e) => set({ stage: e.target.value })} className="h-9" />
          </Field>
          <Field id="acc-currency" label="Currency">
            <Pick id="acc-currency" value={form.currency} options={(["USD", "GBP", "EUR"] as const).map((c) => ({ value: c, label: c }))} onChange={(currency) => set({ currency })} />
          </Field>
          <Field id="acc-balance" label="Initial balance" issue={issueFor("initialBalance")}>
            <Input
              id="acc-balance"
              inputMode="decimal"
              defaultValue={form.initialBalance ? String(form.initialBalance) : ""}
              onChange={(e) => set({ initialBalance: num(e.target.value) })}
              aria-invalid={!!issueFor("initialBalance") || undefined}
              className={cn("h-9 tabular-nums", invalidClass)}
            />
          </Field>
          <Field id="acc-start" label="Start date" issue={issueFor("startDate")}>
            <Input id="acc-start" type="date" defaultValue={form.startDate} onChange={(e) => set({ startDate: e.target.value })} aria-invalid={!!issueFor("startDate") || undefined} className={cn("h-9", invalidClass)} />
          </Field>
          <Field id="acc-be" label="Breakeven threshold (±R)" issue={issueFor("breakevenR")} hint="A trade within this many R of zero is breakeven.">
            <Input id="acc-be" inputMode="decimal" defaultValue={String(form.breakevenR)} onChange={(e) => set({ breakevenR: num(e.target.value) })} className={cn("h-9 tabular-nums", invalidClass)} />
          </Field>
        </div>
      </Section>

      <Section id="firm-rules" title="Firm rules" description={r.source ? `This account's limits, entered from ${r.source}. Turn on only the rules your firm has.` : "This account's limits, as your firm sets them. Turn on only the rules your firm has."}>
        <LimitRow id="daily" label="Daily loss" limit={r.dailyLoss} issue={issueFor("dailyLoss")} onToggle={(on) => toggleLimit("dailyLoss", on)} onChange={(l) => r.dailyLoss && setRule("dailyLoss", { ...r.dailyLoss, ...l })}>
          {r.dailyLoss ? (
            <>
              <Field id="daily-base" label="% of">
                <Pick
                  id="daily-base"
                  value={r.dailyLoss.base}
                  options={[
                    { value: "initial-balance", label: "Initial balance" },
                    { value: "day-start-balance", label: "Balance at day start" },
                    { value: "day-start-equity", label: "Equity at day start" },
                  ]}
                  onChange={(base) => setRule("dailyLoss", { ...r.dailyLoss!, base })}
                />
              </Field>
              <Field id="daily-reset" label="Resets at" hint={`Time zone: ${r.dailyLoss.resetZone}`}>
                <Input id="daily-reset" type="time" defaultValue={r.dailyLoss.resetTime} onChange={(e) => setRule("dailyLoss", { ...r.dailyLoss!, resetTime: e.target.value })} className="h-9 tabular-nums" />
              </Field>
            </>
          ) : null}
        </LimitRow>
        <LimitRow id="max" label="Max loss" limit={r.maxLoss} issue={issueFor("maxLoss")} onToggle={(on) => toggleLimit("maxLoss", on)} onChange={(l) => r.maxLoss && setRule("maxLoss", { ...r.maxLoss, ...l })}>
          {r.maxLoss ? (
            <>
              <Field id="max-kind" label="Static or trailing">
                <Pick
                  id="max-kind"
                  value={r.maxLoss.kind}
                  options={[
                    { value: "static", label: "Static (from the initial balance)" },
                    { value: "trailing", label: "Trailing" },
                  ]}
                  onChange={(kind) => setRule("maxLoss", { ...r.maxLoss!, kind })}
                />
              </Field>
              {r.maxLoss.kind === "trailing" ? (
                <Field id="max-trail" label="Trails">
                  <Pick
                    id="max-trail"
                    value={r.maxLoss.trailingBase ?? ""}
                    options={[
                      { value: "highest-balance", label: "Highest balance" },
                      { value: "highest-equity", label: "Highest equity" },
                    ]}
                    onChange={(trailingBase) => setRule("maxLoss", { ...r.maxLoss!, trailingBase })}
                    invalid={!!issueFor("maxLoss") && !r.maxLoss.trailingBase}
                  />
                </Field>
              ) : null}
            </>
          ) : null}
        </LimitRow>
        <LimitRow id="target" label="Profit target" limit={r.profitTarget} issue={issueFor("profitTarget")} onToggle={(on) => toggleLimit("profitTarget", on)} onChange={(l) => setRule("profitTarget", l)} />
        <LimitRow id="weekly" label="Weekly target" limit={r.weeklyTarget} issue={issueFor("weeklyTarget")} onToggle={(on) => toggleLimit("weeklyTarget", on)} onChange={(l) => setRule("weeklyTarget", l)} />
        <LimitRow id="monthly" label="Monthly target" limit={r.monthlyTarget} issue={issueFor("monthlyTarget")} onToggle={(on) => toggleLimit("monthlyTarget", on)} onChange={(l) => setRule("monthlyTarget", l)} />
        <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <Field id="min-days" label="Minimum trading days" issue={issueFor("minTradingDays")} hint="Leave empty if your firm has none.">
            <Input
              id="min-days"
              inputMode="numeric"
              defaultValue={r.minTradingDays === undefined ? "" : String(r.minTradingDays)}
              onChange={(e) => setRule("minTradingDays", e.target.value.trim() === "" ? undefined : num(e.target.value))}
              className={cn("h-9 tabular-nums", invalidClass)}
            />
          </Field>
          <Field id="payouts" label="Payout dates" hint="For example: every 14 days from the first trade.">
            <Input id="payouts" defaultValue={r.payoutDates ?? ""} onChange={(e) => setRule("payoutDates", e.target.value || undefined)} className="h-9" />
          </Field>
        </div>
      </Section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {checked ? (
          <p role="status" className={cn("type-label", errors.length ? "text-ochre" : "text-muted-foreground")}>
            {errors.length ? `${errors.length} ${errors.length === 1 ? "field needs" : "fields need"} a look.` : "Everything checks out. Saving arrives with accounts (Phase 2)."}
          </p>
        ) : null}
        <Link href="/lab/settings/accounts" className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
        <Button type="submit">Check and save</Button>
      </div>
    </form>
  );
}
