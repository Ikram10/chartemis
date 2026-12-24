"use client";

import { useLeaveGuard } from "@/components/editing/editing";
import { ChevronRight, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActionResult, AddTypeResult } from "@/lib/accounts/actions";
import { AddTypeDialog } from "./account-controls";
import { callAction } from "@/lib/accounts/call-action";
import {
  CURRENCIES,
  CURRENCY_SYMBOL,
  DAILY_LOSS_BASES,
  NEW_ACCOUNT_ID,
  newDailyLoss,
  parseDecimal,
  RESET_ZONES,
  validateAccount,
  type AccountForm as Account,
  type AccountTypeOption,
  type Currency,
  type PersonalRule,
  type FirmLimitForm,
  type FirmRules,
  type FormIssue,
  type LimitMode,
} from "@/lib/accounts/model";
import { Unread } from "@/components/unread";
import { cn } from "@/lib/utils";
import { MASK } from "@/lib/view-mode";
import { Field, LAB_NOTE, Money, MoneyInput, Pick, Section, usePrivacy } from "./form-parts";

const dateLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A firm limit as text; an amount is money, so it is masked in privacy. */
function LimitText({ limit, suffix = "", currency }: { limit: FirmLimitForm | undefined; suffix?: string; currency: Currency }) {
  const hidden = usePrivacy();
  if (!limit) return <span className="text-muted-foreground">Not set</span>;
  const text = limit.mode === "pct" ? `${limit.value}%` : hidden ? MASK : `${CURRENCY_SYMBOL[currency]}${limit.value.toLocaleString("en-US")}`;
  return (
    <span className="tabular-nums">
      {text}
      {suffix}
    </span>
  );
}

/** The lab (3R-ii-a): your risk rules live on Settings → Risk now; this points there. */
export function RiskRulesLink() {
  return (
    <Section id="personal-rules" title="Your rules (all accounts)" description="Your own risk rules apply to every account, beside each firm's rules above.">
      <Link href="/lab/settings/risk" className="type-body self-start rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Set them on Risk
      </Link>
    </Section>
  );
}

/** Your own risk rules (Settings → Risk): shown apart from any firm's rules, for every account. */
export function PersonalRules({ rules, riskHref }: { rules: readonly PersonalRule[]; riskHref: Route }) {
  return (
    <Section id="personal-rules" title="Your rules (all accounts)" description="Your own risk rules apply to every account, alongside any firm's rules.">
      {rules.length ? (
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
          {rules.map((r) => (
            <div key={r.label} className={cn("flex items-baseline justify-between gap-3 border-t border-border pt-2", r.label === "Drawdown rule" && "sm:col-span-2")}>
              <dt className="type-body whitespace-nowrap text-muted-foreground">{r.label}</dt>
              <dd className={cn("type-body tabular-nums", r.label === "Drawdown rule" ? "text-left" : "text-right")}>{r.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="type-body text-muted-foreground">No risk rules yet.</p>
      )}
      <Link href={riskHref} className="type-body self-start rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {rules.length ? "Edit them on Risk" : "Set them on Risk"}
      </Link>
    </Section>
  );
}

export interface AccountRow {
  readonly account: Account;
  readonly typeName: string;
  /** Balance now, after trades, payouts and resets; null when it couldn't be read. */
  readonly balance: number | null;
}

/** Accounts list (design-direction §2.11): any prop firm, added by you; each row carries its own firm's rules. */
export function AccountsList({
  rows,
  basePath = "/lab/settings",
  rowActions,
  children,
  withPersonalRules = true,
}: {
  rows: readonly AccountRow[];
  basePath?: string;
  /** Archive and restore, on the real pages. */
  rowActions?: Readonly<Record<string, ReactNode>>;
  /** Sections between the list and your rules. */
  children?: ReactNode;
  /** Off when the page draws your rules itself, outside the part that loads. */
  withPersonalRules?: boolean;
}) {
  const addHref = `${basePath}/accounts/add` as Route;
  const addLink = (
    <Link href={addHref} className={buttonVariants()}>
      <Plus aria-hidden strokeWidth={1.5} />
      Add account
    </Link>
  );
  return (
    <>
      <Section id="accounts-list" title="Accounts" description="Add an account for any prop firm or broker, with that firm's own rules." action={rows.length ? addLink : undefined}>
        {rows.length === 0 ? (
          <EmptyState title="No accounts yet" description="Add your first account to set its balance and your firm's limits." action={addLink} />
        ) : (
          <>
          {rows.some((r) => r.balance === null) ? <Unread what="Your balances" /> : null}
          <Table>
            <caption className="sr-only">Your accounts</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Account and firm rules</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Initial</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead>Status</TableHead>
                {rowActions ? <TableHead>Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ account: a, typeName, balance }) => (
                <TableRow key={a.id} className={cn("[&>td]:align-top", a.status === "archived" && "[&>td]:text-muted-foreground")}>
                  <TableCell className="py-3 whitespace-normal">
                    <Link
                      href={`${basePath}/accounts/${a.id}` as Route}
                      className="group inline-flex items-center gap-1 rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {a.name}
                      <ChevronRight aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                    </Link>
                    <p className="type-label text-muted-foreground">
                      {a.firm || "Personal"} · {a.currency} · since {dateLabel(a.startDate)}
                    </p>
                    <p className="type-label mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                      <span>
                        Daily loss <LimitText limit={a.rules.dailyLoss} currency={a.currency} />
                      </span>
                      <span>
                        Max loss <LimitText limit={a.rules.maxLoss} suffix={a.rules.maxLoss ? ` ${a.rules.maxLoss.kind}` : ""} currency={a.currency} />
                      </span>
                      <span>
                        Target <LimitText limit={a.rules.profitTarget} currency={a.currency} />
                      </span>
                      <span>Min days {a.rules.minTradingDays ?? "not set"}</span>
                    </p>
                    {a.rules.source ? <p className="type-label mt-1 text-muted-foreground">Firm rules from {a.rules.source}: the firm&apos;s limits, not your own risk rules.</p> : null}
                  </TableCell>
                  <TableCell className="py-3">{typeName}</TableCell>
                  <TableCell className="py-3 text-right">
                    <Money usd={a.initialBalance} symbol={CURRENCY_SYMBOL[a.currency]} />
                  </TableCell>
                  <TableCell className="py-3 text-right">
                    {balance === null ? <span className="text-muted-foreground">Not read</span> : <Money usd={balance} symbol={CURRENCY_SYMBOL[a.currency]} />}
                  </TableCell>
                  <TableCell className="py-3">{a.status === "archived" ? <span className="type-label inline-flex h-6 items-center rounded-sm bg-raised px-2">Archived</span> : "Active"}</TableCell>
                  {rowActions ? <TableCell className="py-2">{rowActions[a.id]}</TableCell> : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </>
        )}
      </Section>
      {children}
      {withPersonalRules ? <RiskRulesLink /> : null}
    </>
  );
}

/* ----------------------------------------------------------------- the form ----------------------------------------------------------------- */

type LimitKey = "dailyLoss" | "maxLoss" | "profitTarget" | "weeklyTarget" | "monthlyTarget";

function LimitRow({
  id,
  label,
  limit,
  issue,
  currency,
  onToggle,
  onChange,
  children,
}: {
  id: string;
  label: string;
  limit: FirmLimitForm | undefined;
  issue?: FormIssue;
  currency: Currency;
  onToggle: (on: boolean) => void;
  onChange: (next: { mode: LimitMode; value: number }) => void;
  children?: ReactNode;
}) {
  const modes = [
    { value: "pct", label: "Percent" },
    { value: "amount", label: `Amount (${CURRENCY_SYMBOL[currency]})` },
  ] as const;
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
          <Field id={`${id}-mode`} label="Measured in">
            {/* A % and an amount mean different things, so changing the unit clears the number. */}
            <Pick id={`${id}-mode`} value={limit.mode} options={modes} onChange={(mode) => mode !== limit.mode && onChange({ mode, value: NaN })} />
          </Field>
          {limit.mode === "amount" ? (
            <Field id={`${id}-value`} label="Amount" issue={issue}>
              <MoneyInput id={`${id}-value`} value={limit.value} symbol={CURRENCY_SYMBOL[currency]} onChange={(value) => onChange({ mode: limit.mode, value })} />
            </Field>
          ) : (
            <Field id={`${id}-value`} label="Percent" issue={issue} hint="Of the base balance.">
              <Input
                id={`${id}-value`}
                inputMode="decimal"
                defaultValue={Number.isNaN(limit.value) ? "" : String(limit.value)}
                onChange={(e) => onChange({ mode: limit.mode, value: parseDecimal(e.target.value) })}
                className="tabular-nums"
              />
            </Field>
          )}
          {children}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Add or edit an account with its firm's rules (Ikram, 21 Nov 2026: any prop firm). Each rule is
 * optional. Errors block saving; a warning is shown first, then "Save anyway" goes through.
 * Without `onSave` (the lab) nothing is saved: it shows what would be saved or what to fix.
 */
export function AccountFormView({
  initial,
  types,
  basePath = "/lab/settings",
  onSave,
  onAddType,
}: {
  initial: Account;
  types: readonly AccountTypeOption[];
  basePath?: string;
  onSave?: (form: Account) => Promise<ActionResult>;
  onAddType?: (name: string, isBacktest: boolean) => Promise<AddTypeResult>;
}) {
  const router = useRouter();
  const isNew = initial.id === NEW_ACCOUNT_ID;
  // Saving or Cancel returns where Edit was opened: the account's status (a new account, the list).
  const back = (isNew ? `${basePath}/accounts` : `${basePath}/accounts/${initial.id}`) as Route;
  useEffect(() => router.prefetch(back), [router, back]);
  const hidden = usePrivacy() && !isNew;
  const [form, setForm] = useState<Account>(initial);
  const [checked, setChecked] = useState(false);
  // On a new account, Base follows Initial until it is edited. A saved account's base never moves by itself.
  const [baseFollows, setBaseFollows] = useState(isNew);
  const [baseRevision, setBaseRevision] = useState(0);
  const [shownWarnings, setShownWarnings] = useState<string | null>(null);
  const [confirmedWarnings, setConfirmedWarnings] = useState<string | null>(null);
  const [serverIssue, setServerIssue] = useState<{ field?: string; message: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const issues = validateAccount(form);
  const issueFor = (field: string): FormIssue | undefined => {
    if (serverIssue?.field === field) return { field, level: "error", message: serverIssue.message };
    return checked ? issues.find((i) => i.field === field) : undefined;
  };
  const set = (patch: Partial<Account>) => {
    setServerIssue(null);
    setForm((f) => ({ ...f, ...patch }));
  };
  const setRule = <K extends keyof FirmRules>(key: K, value: FirmRules[K] | undefined) => {
    setServerIssue(null);
    setForm((f) => {
      const rules = { ...f.rules } as Record<string, unknown>;
      if (value === undefined) delete rules[key];
      else rules[key] = value;
      return { ...f, rules: rules as FirmRules };
    });
  };
  const toggleLimit = (key: LimitKey, on: boolean) => {
    if (!on) return setRule(key, undefined);
    if (key === "dailyLoss") return setRule(key, newDailyLoss());
    if (key === "maxLoss") return setRule(key, { mode: "pct", value: NaN, kind: "static" });
    setRule(key, { mode: "pct", value: NaN });
  };
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const r = form.rules;
  // Includes the values: a different number is a different warning, and needs its own look.
  const warningKey = JSON.stringify([warnings.map((w) => w.field), form.initialBalance, form.baseBalance, r.profitTarget, r.weeklyTarget, r.monthlyTarget]);
  const needsSecondLook = warnings.length > 0 && shownWarnings !== warningKey;
  const awaitingSecondSave = warnings.length > 0 && shownWarnings === warningKey && confirmedWarnings !== warningKey;
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  // Leaving with unsaved edits asks first (links, Back, closing the tab), as the Models editor does.
  useLeaveGuard(dirty && !!onSave, { message: "You have unsaved changes to this account. Leave without saving?" });
  const symbol = CURRENCY_SYMBOL[form.currency];
  const zones = RESET_ZONES.includes(r.dailyLoss?.resetZone as (typeof RESET_ZONES)[number]) || !r.dailyLoss ? RESET_ZONES : [r.dailyLoss.resetZone, ...RESET_ZONES];

  const focusFirst = (selector: string) => requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(selector)?.focus());

  const statusText = () => {
    if (saving) return "Saving…";
    if (serverIssue) return serverIssue.message;
    if (!checked) return onSave ? "" : LAB_NOTE;
    if (errors.length) return `${errors.length} ${errors.length === 1 ? "field needs" : "fields need"} a look.`;
    if (awaitingSecondSave) return `${warnings[0]!.message} Check it, or choose Save anyway.`;
    return onSave ? "" : `Everything checks out. ${LAB_NOTE}`;
  };

  return (
    <form
      ref={formRef}
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setChecked(true);
        setServerIssue(null);
        if (errors.length) return void focusFirst("[aria-invalid=true]");
        if (needsSecondLook) {
          setShownWarnings(warningKey);
          return void focusFirst("[data-warning=true]");
        }
        setConfirmedWarnings(warningKey);
        if (!onSave) return;
        startSaving(async () => {
          const result = await callAction(() => onSave(form));
          if (result.ok) {
            router.push(back);
            return;
          }
          setServerIssue({ field: result.field, message: result.message });
          focusFirst("[aria-invalid=true]");
        });
      }}
    >
      <Section id="account-details" title="Account" description="Fields marked * are required.">
        {hidden ? <p className="type-label text-muted-foreground">Privacy is on, so amounts are hidden and can&apos;t be edited. Turn it off to change them.</p> : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="acc-name" label="Name" required issue={issueFor("name")}>
            <Input id="acc-name" defaultValue={form.name} placeholder="e.g. FTMO 100k Challenge" onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field id="acc-firm" label="Firm" hint="Leave empty for a personal account." issue={issueFor("firm")}>
            <Input id="acc-firm" defaultValue={form.firm} placeholder="e.g. FTMO" onChange={(e) => set({ firm: e.target.value })} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <Field id="acc-type" label="Type" issue={issueFor("type")}>
              <Pick id="acc-type" value={form.typeId} options={types.map((t) => ({ value: t.id, label: t.name }))} onChange={(typeId) => set({ typeId })} />
            </Field>
            <AddTypeDialog onAdd={onAddType} onAdded={(typeId) => set({ typeId })} />
          </div>
          {isNew ? (
            <Field id="acc-currency" label="Currency" hint="Set once, when the account is added.">
              <Pick id="acc-currency" value={form.currency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} onChange={(currency) => set({ currency })} />
            </Field>
          ) : (
            <div className="flex flex-col gap-1.5">
              <span className="type-label text-muted-foreground">Currency</span>
              <p className="type-body flex h-8 items-center">{form.currency}</p>
              <span className="type-label text-muted-foreground">Set when the account was added, so amounts keep their meaning.</span>
            </div>
          )}
          <Field id="acc-start" label="Start date" required issue={issueFor("startDate")}>
            <Input id="acc-start" type="date" defaultValue={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
          <Field id="acc-balance" label="Initial balance" required issue={issueFor("initialBalance")}>
            <MoneyInput
              id="acc-balance"
              revealed={isNew}
              value={form.initialBalance}
              symbol={symbol}
              onChange={(initialBalance) => {
                if (baseFollows) {
                  set({ initialBalance, baseBalance: initialBalance });
                  setBaseRevision((n) => n + 1);
                } else set({ initialBalance });
              }}
            />
          </Field>
          <Field id="acc-base" label="Base balance" required issue={issueFor("baseBalance")} hint={baseFollows ? "Follows the initial balance until you change it. Every % limit uses this." : "Every % limit uses this. A scaling plan raises it."}>
            <MoneyInput
              key={baseRevision}
              id="acc-base"
              revealed={isNew}
              value={form.baseBalance}
              symbol={symbol}
              onChange={(baseBalance) => {
                setBaseFollows(false);
                set({ baseBalance });
              }}
            />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="type-label text-muted-foreground">Breakeven threshold</span>
            <p className="type-body flex h-8 items-center tabular-nums">±{form.breakevenR}R</p>
            {isNew ? (
              <span className="type-label text-muted-foreground">Change it in Trading after saving.</span>
            ) : dirty ? (
              <span className="type-label text-muted-foreground">Save first to change it in Trading.</span>
            ) : (
              <Link href={`${basePath}/trading` as Route} className="type-label self-start rounded-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                Change in Trading
              </Link>
            )}
          </div>
        </div>
      </Section>

      <Section id="firm-rules" title="Firm rules" description={r.source ? `This account's limits, entered from ${r.source}. Turn on only the rules your firm has.` : "This account's limits, as your firm sets them. Turn on only the rules your firm has."}>
        <LimitRow id="daily" label="Daily loss" limit={r.dailyLoss} issue={issueFor("dailyLoss")} currency={form.currency} onToggle={(on) => toggleLimit("dailyLoss", on)} onChange={(l) => r.dailyLoss && setRule("dailyLoss", { ...r.dailyLoss, ...l })}>
          {r.dailyLoss ? (
            <>
              <Field id="daily-from" label="Measured from" hint="Where the day's loss is counted from." className="sm:col-span-2">
                <Pick id="daily-from" value={r.dailyLoss.basis} options={DAILY_LOSS_BASES} onChange={(basis) => setRule("dailyLoss", { ...r.dailyLoss!, basis })} />
              </Field>
              <Field id="daily-reset" label="Resets at" issue={issueFor("dailyReset")}>
                <Input id="daily-reset" type="time" defaultValue={r.dailyLoss.resetTime} onChange={(e) => setRule("dailyLoss", { ...r.dailyLoss!, resetTime: e.target.value })} className="tabular-nums" />
              </Field>
              <Field id="daily-zone" label="Time zone" issue={issueFor("dailyZone")}>
                <Pick id="daily-zone" value={r.dailyLoss.resetZone} options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))} onChange={(resetZone) => setRule("dailyLoss", { ...r.dailyLoss!, resetZone })} />
              </Field>
            </>
          ) : null}
        </LimitRow>
        <LimitRow id="max" label="Max loss" limit={r.maxLoss} issue={issueFor("maxLoss")} currency={form.currency} onToggle={(on) => toggleLimit("maxLoss", on)} onChange={(l) => r.maxLoss && setRule("maxLoss", { ...r.maxLoss, ...l })}>
          {r.maxLoss ? (
            <>
              <Field id="max-kind" label="Static or trailing" className={r.maxLoss.kind === "static" ? "sm:col-span-2" : undefined}>
                <Pick
                  id="max-kind"
                  value={r.maxLoss.kind}
                  options={[
                    { value: "static", label: "Static (from the base balance)" },
                    { value: "trailing", label: "Trailing" },
                  ]}
                  onChange={(kind) => setRule("maxLoss", { ...r.maxLoss!, kind })}
                />
              </Field>
              {r.maxLoss.kind === "trailing" ? (
                <Field id="max-trail" label="Trails" issue={issueFor("maxLossTrail")}>
                  <Pick
                    id="max-trail"
                    value={r.maxLoss.trailingBase ?? ""}
                    options={[
                      { value: "highest_balance", label: "Highest balance" },
                      { value: "highest_equity", label: "Highest equity" },
                    ]}
                    onChange={(trailingBase) => setRule("maxLoss", { ...r.maxLoss!, trailingBase })}
                  />
                </Field>
              ) : null}
            </>
          ) : null}
        </LimitRow>
        <LimitRow id="target" label="Profit target" limit={r.profitTarget} issue={issueFor("profitTarget")} currency={form.currency} onToggle={(on) => toggleLimit("profitTarget", on)} onChange={(l) => setRule("profitTarget", l)} />
        <LimitRow id="weekly" label="Weekly target" limit={r.weeklyTarget} issue={issueFor("weeklyTarget")} currency={form.currency} onToggle={(on) => toggleLimit("weeklyTarget", on)} onChange={(l) => setRule("weeklyTarget", l)} />
        <LimitRow id="monthly" label="Monthly target" limit={r.monthlyTarget} issue={issueFor("monthlyTarget")} currency={form.currency} onToggle={(on) => toggleLimit("monthlyTarget", on)} onChange={(l) => setRule("monthlyTarget", l)} />
        <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <Field id="min-days" label="Minimum trading days" issue={issueFor("minTradingDays")} hint="Whole days, 1 or more. Leave empty if your firm has none.">
            <Input
              id="min-days"
              inputMode="numeric"
              placeholder="e.g. 4"
              value={r.minTradingDays === undefined ? "" : String(r.minTradingDays)}
              // Whole days only: anything but a digit is dropped as it is typed.
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                setRule("minTradingDays", digits === "" ? undefined : Number(digits));
              }}
              className="tabular-nums"
            />
          </Field>
          <Field id="payouts" label="Payout dates" hint="For example: every 14 days from the first trade." issue={issueFor("payoutDates")}>
            <Input id="payouts" defaultValue={r.payoutDates ?? ""} onChange={(e) => setRule("payoutDates", e.target.value || undefined)} />
          </Field>
          <Field id="rules-source" label="Rules source" hint="Optional. Where these limits come from, such as your firm's terms." issue={issueFor("source")} className="sm:col-span-2">
            <Input id="rules-source" defaultValue={r.source ?? ""} placeholder="e.g. FTMO's published terms" onChange={(e) => setRule("source", e.target.value || undefined)} />
          </Field>
        </div>
        <div className="flex flex-col gap-1 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <span id="news-flag-label" className="type-body font-medium">
              Firm news restriction
            </span>
            <label className="type-label flex items-center gap-2 text-muted-foreground">
              {form.enforceNewsLockout ? "On" : "Off"}
              <Switch checked={form.enforceNewsLockout} onCheckedChange={(enforceNewsLockout) => set({ enforceNewsLockout })} aria-labelledby="news-flag-label" aria-describedby="news-flag-hint" />
            </label>
          </div>
          <span id="news-flag-hint" className="type-label text-muted-foreground">
            Records that this firm restricts trading around news. Your own news rules apply to every account either way.
          </span>
        </div>
      </Section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <p role="status" className={cn("type-label", (checked && (errors.length || awaitingSecondSave)) || serverIssue ? "text-warn" : "text-muted-foreground")}>
          {statusText()}
        </p>
        <Link href={back} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
        <Button type="submit" disabled={saving}>
          {awaitingSecondSave ? "Save anyway" : onSave ? "Save account" : "Check and save"}
        </Button>
      </div>
    </form>
  );
}

/** Q89: an archived account can be renamed or restored. Everything else stays as it was. */
export function ArchivedAccountView({
  account,
  typeName,
  basePath = "/lab/settings",
  onRename,
  restore,
}: {
  account: Account;
  typeName: string;
  basePath?: string;
  onRename?: (id: string, name: string) => Promise<ActionResult>;
  restore: ReactNode;
}) {
  const [name, setName] = useState(account.name);
  const [savedName, setSavedName] = useState(account.name);
  const [status, setStatus] = useState<{ text: string; problem: boolean } | null>(null);
  // After a rename the page refreshes with the new name: take it, and keep the "Saved." message.
  if (account.name !== savedName) {
    setSavedName(account.name);
    setName(account.name);
  }
  const [saving, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const symbol = CURRENCY_SYMBOL[account.currency];
  const r = account.rules;
  const issue: FormIssue | undefined = status?.problem ? { field: "name", level: "error", message: status.text } : undefined;
  const facts: readonly [string, ReactNode][] = [
    ["Firm", account.firm || "Personal"],
    ["Type", typeName],
    // Stage left the form in 3R-ii-b; an older account keeps showing its own.
    ...(account.stage ? [["Stage", account.stage] as [string, ReactNode]] : []),
    ["Currency", account.currency],
    ["Start date", dateLabel(account.startDate)],
    ["Initial balance", <Money key="initial" usd={account.initialBalance} symbol={symbol} />],
    ["Base balance", <Money key="base" usd={account.baseBalance} symbol={symbol} />],
    ["Breakeven threshold", `±${account.breakevenR}R`],
    ["Daily loss", <LimitText key="daily" limit={r.dailyLoss} currency={account.currency} />],
    ["Max loss", <LimitText key="max" limit={r.maxLoss} suffix={r.maxLoss ? ` ${r.maxLoss.kind}` : ""} currency={account.currency} />],
    ["Profit target", <LimitText key="target" limit={r.profitTarget} currency={account.currency} />],
    ["Minimum trading days", r.minTradingDays ?? "Not set"],
  ];
  return (
    <div className="flex flex-col gap-6">
      <Section id="archived-account" title="Archived account" description="An archived account can be renamed or restored. Restore it to change anything else." action={restore}>
        <form
          className="flex flex-wrap items-start gap-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setStatus(null);
            const clean = name.trim();
            if (!clean) {
              setStatus({ text: "Give the account a name.", problem: true });
              return void requestAnimationFrame(() => inputRef.current?.focus());
            }
            if (!onRename) return setStatus({ text: LAB_NOTE, problem: false });
            start(async () => {
              const result = await callAction(() => onRename(account.id, clean));
              setStatus(result.ok ? { text: "Saved.", problem: false } : { text: result.message, problem: true });
              if (!result.ok) inputRef.current?.focus();
            });
          }}
        >
          <Field id="archived-name" label="Name" issue={issue} className="min-w-56 flex-1">
            <Input
              ref={inputRef}
              id="archived-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setStatus(null);
              }}
            />
          </Field>
          <Button type="submit" size="lg" variant="outline" disabled={saving} className="mt-[22px]">
            {saving ? "Saving…" : "Save name"}
          </Button>
          <span role="status" className="type-label w-full text-muted-foreground">
            {status && !status.problem ? status.text : ""}
          </span>
        </form>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 border-t border-border pt-2">
              <dt className="type-body text-muted-foreground">{label}</dt>
              <dd className="type-body text-right tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {r.source ? <p className="type-label text-muted-foreground">Firm rules from {r.source}: the firm&apos;s limits, not your own risk rules.</p> : null}
      </Section>
      <Link href={`${basePath}/accounts` as Route} className={cn(buttonVariants({ variant: "outline" }), "self-end")}>
        Back to accounts
      </Link>
    </div>
  );
}
