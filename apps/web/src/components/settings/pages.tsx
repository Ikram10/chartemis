"use client";

import { Info, Plus } from "lucide-react";
import Link from "@/components/ui/link";
import { useState } from "react";
import { pageTabClass, PageTabs } from "@/components/shell/page-tabs";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ACCOUNTS,
  COMMISSION_RULES,
  validateCommission,
  type CommissionDraft,
} from "@/lab/settings-data";
import { Field, Money, MoneyInput, Pick, Section } from "./form-parts";

/* ----------------------------------------------------------------- Rules & Fees ----------------------------------------------------------------- */

export type RulesFeesTab = "tp-sl" | "commissions";

function RulesFeesTabs({ tab }: { tab: RulesFeesTab }) {
  return (
    <PageTabs label="Rules and fees">
      <Link href="/lab/settings/rules-fees" aria-current={tab === "tp-sl" ? "page" : undefined} className={pageTabClass(tab === "tp-sl")}>
        Take profit / Stop loss
      </Link>
      <Link href="/lab/settings/rules-fees/commissions" aria-current={tab === "commissions" ? "page" : undefined} className={pageTabClass(tab === "commissions")}>
        Commissions &amp; fees
      </Link>
    </PageTabs>
  );
}

const MODE_LABEL = { "per-lot": "Per lot (round turn)", "per-execution": "Per execution" } as const;

function AddCommissionDialog({ defaultOpen }: { defaultOpen: boolean }) {
  const [draft, setDraft] = useState<CommissionDraft>({ accountId: "", symbol: null, mode: "", commission: null, fee: null });
  const [allSymbols, setAllSymbols] = useState(true);
  const [checked, setChecked] = useState(false);
  const issues = validateCommission(draft);
  const issue = (f: string) => (checked ? issues.find((i) => i.field === f) : undefined);
  const money = (v: number) => (Number.isNaN(v) ? null : v);
  return (
    <Dialog defaultOpen={defaultOpen}>
      <DialogTrigger render={<Button />}>
        <Plus aria-hidden strokeWidth={1.5} />
        Add rule
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add rule</DialogTitle>
          <DialogDescription>Applies commission and fees to matching trades when they are imported.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setChecked(true);
          }}
        >
          {checked && issues.length ? (
            <p role="alert" className="type-label rounded-md chip-warn px-3 py-2">
              {issues.length} {issues.length === 1 ? "field needs" : "fields need"} a value.
            </p>
          ) : null}
          <Field id="cr-account" label="Account" issue={issue("account")}>
            <Pick id="cr-account" value={draft.accountId} options={ACCOUNTS.map((a) => ({ value: a.id, label: a.name }))} onChange={(accountId) => setDraft({ ...draft, accountId })} />
          </Field>
          <label className="type-body flex items-center gap-2">
            <Switch checked={allSymbols} onCheckedChange={(v) => setAllSymbols(v)} aria-label="All symbols" />
            All symbols
          </label>
          {!allSymbols ? (
            <Field id="cr-symbol" label="Symbol">
              <Pick id="cr-symbol" value={draft.symbol ?? ""} options={["EUR/USD", "USD/CAD"].map((s) => ({ value: s, label: s }))} onChange={(symbol) => setDraft({ ...draft, symbol })} />
            </Field>
          ) : null}
          <Field id="cr-mode" label="Mode" issue={issue("mode")} hint="Per lot is how cTrader charges FTMO accounts.">
            <Pick
              id="cr-mode"
              value={draft.mode}
              options={[
                { value: "per-lot", label: MODE_LABEL["per-lot"] },
                { value: "per-execution", label: MODE_LABEL["per-execution"] },
              ]}
              onChange={(mode) => setDraft({ ...draft, mode })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field id="cr-commission" label="Commission" issue={issue("commission")}>
              <MoneyInput id="cr-commission" value={draft.commission} onChange={(v) => setDraft({ ...draft, commission: money(v) })} />
            </Field>
            <Field id="cr-fee" label="Fee" issue={issue("fee")}>
              <MoneyInput id="cr-fee" value={draft.fee} onChange={(v) => setDraft({ ...draft, fee: money(v) })} />
            </Field>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
            <Button type="submit">Create</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Rules & Fees (`2cbefd94`, `5a59f2ca`): default TP/SL levels (none yet) and commission rules with a per-lot mode. */
export function RulesFees({ tab, addOpen = false }: { tab: RulesFeesTab; addOpen?: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      <RulesFeesTabs tab={tab} />
      {tab === "tp-sl" ? (
        <>
          <p className="type-body flex items-center gap-2 rounded-md bg-[color-mix(in_srgb,var(--color-moonlight)_var(--tint-strength),transparent)] px-3 py-2">
            <Info aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-moonlight" />
            Default levels apply only to newly imported trades. To fill in older trades, select them in the Trades table.
          </p>
          <div className="card-surface">
            <EmptyState
              title="No default levels yet"
              description="A default fills in a missing target or stop when a trade is imported. Your trades keep their own levels."
              action={
                <Button variant="outline" disabled>
                  <Plus aria-hidden strokeWidth={1.5} />
                  Add default
                </Button>
              }
            />
          </div>
        </>
      ) : (
        <Section id="commission-rules" title="Commissions & fees" description="Applied to matching trades when they are imported. Costs in the import file take priority." action={<AddCommissionDialog key={String(addOpen)} defaultOpen={addOpen} />}>
          <Table>
            <caption className="sr-only">Commission rules</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Symbols</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead className="text-right">Commission</TableHead>
                <TableHead className="text-right">Fee</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {COMMISSION_RULES.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{ACCOUNTS.find((a) => a.id === c.accountId)!.name}</TableCell>
                  <TableCell>{c.symbol ?? "All symbols"}</TableCell>
                  <TableCell>{MODE_LABEL[c.mode]}</TableCell>
                  <TableCell className="text-right">
                    <Money usd={c.commission} />
                    {c.mode === "per-lot" ? <span className="type-label text-muted-foreground"> / lot</span> : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <Money usd={c.fee} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
    </div>
  );
}
