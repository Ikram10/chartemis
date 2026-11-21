"use client";

import { Check, Plus, Search, Undo2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  ACCOUNTS,
  COMMISSION_RULES,
  FTMO_ACCOUNT,
  importHistory,
  searchTags,
  TAG_CATEGORIES_ROWS,
  validateCommission,
  type CommissionDraft,
} from "@/lab/settings-data";
import { Field, invalidClass, Money, Pick, Section } from "./form-parts";

/* ------------------------------------------------------------------- Trading ------------------------------------------------------------------- */

const ASSETS = ["Stocks", "Forex", "Futures", "Options", "Crypto"] as const;

/** Trading (`30e0efbd`): forex only in V1; breakeven in R, not $ or % (design-direction §2.11). */
export function TradingSettings() {
  return (
    <>
      <Section id="trading-assets" title="What do you trade?" description="Chartemis V1 journals forex.">
        <ul className="flex flex-wrap gap-2">
          {ASSETS.map((a) => (
            <li key={a}>
              <span
                aria-disabled={a !== "Forex" || undefined}
                className={cn(
                  "type-body inline-flex h-9 items-center gap-1.5 rounded-full border px-4",
                  a === "Forex" ? "border-(--control-border) bg-raised font-medium" : "border-border text-muted-foreground",
                )}
              >
                {a === "Forex" ? <Check aria-hidden strokeWidth={2} className="size-4" /> : null}
                {a}
                {a === "Forex" ? <span className="sr-only">, selected</span> : <span className="sr-only">, not available</span>}
              </span>
            </li>
          ))}
        </ul>
      </Section>
      <Section id="trading-breakeven" title="Breakeven threshold" description="A trade whose net result is within this many R of zero counts as breakeven. In R, so it scales with each trade's risk.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {ACCOUNTS.map((a) => (
            <Field key={a.id} id={`be-${a.id}`} label={`${a.name} (±R)`} hint="Default ±0.1R, boundary included.">
              <Input id={`be-${a.id}`} inputMode="decimal" defaultValue={a.breakevenR.toFixed(1)} className="h-9 tabular-nums" />
            </Field>
          ))}
        </div>
        <div className="flex items-center justify-end gap-3">
          <span className="type-label text-muted-foreground">Saving arrives with accounts (Phase 2)</span>
          <Button disabled>Save</Button>
        </div>
      </Section>
    </>
  );
}

/* ----------------------------------------------------------------- Rules & Fees ----------------------------------------------------------------- */

export type RulesFeesTab = "tp-sl" | "commissions";

function RulesFeesTabs({ tab }: { tab: RulesFeesTab }) {
  const cls = (active: boolean) =>
    cn(
      "inline-flex h-10 items-center border-b-2 px-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
    );
  return (
    <nav aria-label="Rules and fees" className="flex gap-6 border-b border-border">
      <Link href="/lab/settings/rules-fees" aria-current={tab === "tp-sl" ? "page" : undefined} className={cls(tab === "tp-sl")}>
        Take profit / Stop loss
      </Link>
      <Link href="/lab/settings/rules-fees/commissions" aria-current={tab === "commissions" ? "page" : undefined} className={cls(tab === "commissions")}>
        Commissions &amp; fees
      </Link>
    </nav>
  );
}

const MODE_LABEL = { "per-lot": "Per lot (round turn)", "per-execution": "Per execution" } as const;

function AddCommissionDialog({ defaultOpen }: { defaultOpen: boolean }) {
  const [draft, setDraft] = useState<CommissionDraft>({ accountId: "", symbol: null, mode: "", commission: null, fee: null });
  const [allSymbols, setAllSymbols] = useState(true);
  const [checked, setChecked] = useState(defaultOpen);
  const issues = validateCommission(draft);
  const issue = (f: string) => (checked ? issues.find((i) => i.field === f) : undefined);
  const amount = (v: string) => (v.trim() === "" ? null : Number(v));
  return (
    <Dialog defaultOpen={defaultOpen}>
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
            <p role="alert" className="type-label rounded-md bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-3 py-2 text-ochre">
              {issues.length} {issues.length === 1 ? "field needs" : "fields need"} a value.
            </p>
          ) : null}
          <Field id="cr-account" label="Account" issue={issue("account")}>
            <Pick id="cr-account" value={draft.accountId} options={ACCOUNTS.map((a) => ({ value: a.id, label: a.name }))} onChange={(accountId) => setDraft({ ...draft, accountId })} invalid={!!issue("account")} />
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
              invalid={!!issue("mode")}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field id="cr-commission" label="Commission ($)" issue={issue("commission")}>
              <Input id="cr-commission" inputMode="decimal" onChange={(e) => setDraft({ ...draft, commission: amount(e.target.value) })} aria-invalid={!!issue("commission") || undefined} className={cn("h-9 tabular-nums", invalidClass)} />
            </Field>
            <Field id="cr-fee" label="Fee ($)" issue={issue("fee")}>
              <Input id="cr-fee" inputMode="decimal" onChange={(e) => setDraft({ ...draft, fee: amount(e.target.value) })} aria-invalid={!!issue("fee") || undefined} className={cn("h-9 tabular-nums", invalidClass)} />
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

/** Rules & Fees (`2cbefd94`, `5a59f2ca`): default TP/SL rules (none yet) and commission rules with a per-lot mode. */
export function RulesFees({ tab, addOpen = false }: { tab: RulesFeesTab; addOpen?: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      <RulesFeesTabs tab={tab} />
      {tab === "tp-sl" ? (
        <div className="card-surface flex flex-col items-center gap-3">
          <EmptyState
            title="No default take profit or stop loss rules"
            description="A default rule fills in a missing target or stop on newly imported trades only. The trades you already have keep their own levels."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Button disabled>
                  <Plus aria-hidden strokeWidth={1.5} />
                  Add rule
                </Button>
                <Button variant="outline" disabled>
                  Re-apply to selected trades
                </Button>
              </div>
            }
          />
          <p className="type-label pb-5 text-muted-foreground">Rules arrive with the journal (Phase 4).</p>
        </div>
      ) : (
        <Section
          id="commission-rules"
          title="Commissions & fees"
          description="Applied to matching trades when they are imported. Costs in the import file take priority."
          action={
            <Link href="/lab/settings/rules-fees/commissions/add" className={buttonVariants()}>
              <Plus aria-hidden strokeWidth={1.5} />
              Add rule
            </Link>
          }
        >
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
          <AddCommissionDialog key={String(addOpen)} defaultOpen={addOpen} />
        </Section>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------- Tags --------------------------------------------------------------------- */

export function TagsSettings() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const rows = useMemo(() => searchTags(query, category === "all" ? null : category), [query, category]);
  return (
    <Section
      id="content-tags"
      title="Tags"
      description="Each tag's playbook description shows wherever the tag appears. Execution Window and Session are derived from the open time."
      action={
        <div className="flex gap-2">
          <Button variant="outline" disabled>
            Reset tags
          </Button>
          <Button disabled>
            <Plus aria-hidden strokeWidth={1.5} />
            Add tag
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-60 flex-1">
          <Search aria-hidden strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search tags" placeholder="Search tags" value={query} onChange={(e) => setQuery(e.target.value)} className="h-9 pl-8" />
        </div>
        <div className="w-56">
          <Pick
            id="tag-category"
            label="Category"
            value={category}
            options={[{ value: "all", label: "All categories" }, ...TAG_CATEGORIES_ROWS.map((c) => ({ value: c.id, label: c.label }))]}
            onChange={setCategory}
          />
        </div>
      </div>
      <p role="status" className="type-label text-muted-foreground">
        {rows.length} {rows.length === 1 ? "tag" : "tags"}
      </p>
      <Table>
        <caption className="sr-only">Tags with description and use count</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Used</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={`${r.category}-${r.value}`} className="align-top">
              <TableCell className="py-3 font-medium whitespace-nowrap">{r.value}</TableCell>
              <TableCell className="py-3 whitespace-nowrap">
                {r.categoryLabel}
                {r.derived ? <span className="type-label block text-muted-foreground">derived</span> : null}
              </TableCell>
              <TableCell className="type-body max-w-md py-3 whitespace-normal text-muted-foreground">{r.description ?? "—"}</TableCell>
              <TableCell className="py-3 text-right tabular-nums">{r.used}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

/* ---------------------------------------------------------------- Import history ---------------------------------------------------------------- */

export function ImportHistory() {
  const rows = importHistory();
  return (
    <Section id="import-history" title="Imports" description="Each import can be undone; undoing removes the trades it added. These two rows are the lab's sample imports.">
      <Table>
        <caption className="sr-only">Import history</caption>
        <TableHeader>
          <TableRow>
            <TableHead>File</TableHead>
            <TableHead>Account</TableHead>
            <TableHead>Trades from</TableHead>
            <TableHead className="text-right">Added</TableHead>
            <TableHead className="text-right">Skipped</TableHead>
            <TableHead className="text-right">Needed a stop</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>
              <span className="sr-only">Undo</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">{r.file}</TableCell>
              <TableCell>{r.accountId === FTMO_ACCOUNT.id ? FTMO_ACCOUNT.name : r.accountId}</TableCell>
              <TableCell className="tabular-nums">{r.covers}</TableCell>
              <TableCell className="text-right tabular-nums">{r.added}</TableCell>
              <TableCell className="text-right tabular-nums">{r.skipped}</TableCell>
              <TableCell className="text-right tabular-nums">{r.needsStop}</TableCell>
              <TableCell>
                <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">{r.status}</span>
              </TableCell>
              <TableCell className="text-right">
                <UndoButton file={r.file} added={r.added} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

function UndoButton({ file, added }: { file: string; added: number }) {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" size="sm" aria-label={`Undo ${file}`} />}>
        <Undo2 aria-hidden strokeWidth={1.5} />
        Undo
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Undo this import?</DialogTitle>
          <DialogDescription>
            This removes the {added} {added === 1 ? "trade" : "trades"} that &ldquo;{file}&rdquo; added, with their notes and reviews. In the lab nothing is removed.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Keep import</DialogClose>
          <DialogClose render={<Button variant="outline" />}>
            <Undo2 aria-hidden strokeWidth={1.5} />
            Undo import
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
