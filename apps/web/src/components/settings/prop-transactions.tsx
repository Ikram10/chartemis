"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActionResult } from "@/lib/accounts/actions";
import { callAction } from "@/lib/accounts/call-action";
import { CURRENCY_SYMBOL, type Currency, type FormIssue } from "@/lib/accounts/model";
import { PROP_KINDS, propTotals, validatePropTransaction, type PropKind, type PropTransaction } from "@/lib/accounts/prop";
import { formatMoney, MASK } from "@/lib/view-mode";
import { Field, LAB_NOTE, MoneyInput, Pick, Section, usePrivacy } from "./form-parts";

type Draft = Omit<PropTransaction, "id">;
export type PropInput = Draft;

const kindLabel = (k: PropKind) => PROP_KINDS.find((x) => x.value === k)!.label;
const dateLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function EntryDialog({
  title,
  trigger,
  triggerContent,
  initial,
  currency,
  onSubmit,
}: {
  title: string;
  trigger: React.ReactElement;
  triggerContent: React.ReactNode;
  initial: Draft;
  currency: Currency;
  onSubmit?: (draft: Draft) => Promise<ActionResult>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(initial);
  const [checked, setChecked] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const issues = validatePropTransaction(draft);
  const issue = (field: string): FormIssue | undefined => (checked ? issues.find((i) => i.field === field) : undefined);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(initial);
          setChecked(false);
          setMessage(null);
          setNote("");
        }
      }}
    >
      <DialogTrigger render={trigger}>{triggerContent}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>A payout lowers the balance. A reset starts the account again at its base balance. A fee is only recorded.</DialogDescription>
        </DialogHeader>
        <form
          ref={formRef}
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setChecked(true);
            setMessage(null);
            if (issues.length) return void requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
            if (!onSubmit) return setNote(LAB_NOTE);
            start(async () => {
              const result = await callAction(() => onSubmit({ ...draft, note: draft.note.trim() }));
              if (result.ok) setOpen(false);
              else setMessage(result.message);
            });
          }}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id={`${id}-kind`} label="Kind" issue={issue("kind")}>
              <Pick id={`${id}-kind`} value={draft.kind} options={PROP_KINDS} onChange={(kind) => setDraft((d) => ({ ...d, kind }))} />
            </Field>
            <Field id={`${id}-date`} label="Date" required issue={issue("date")}>
              <Input id={`${id}-date`} type="date" value={draft.occurredOn} onChange={(e) => setDraft((d) => ({ ...d, occurredOn: e.target.value }))} className="h-9" />
            </Field>
            <Field id={`${id}-amount`} label="Amount" required issue={issue("amount")} className="sm:col-span-2">
              <MoneyInput id={`${id}-amount`} revealed={Number.isNaN(initial.amount)} value={draft.amount} symbol={CURRENCY_SYMBOL[currency]} onChange={(amount) => setDraft((d) => ({ ...d, amount }))} />
            </Field>
            <Field id={`${id}-note`} label="Note" issue={issue("note")} className="sm:col-span-2">
              <Input id={`${id}-note`} value={draft.note} placeholder="e.g. 100k Challenge fee" onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} className="h-9" />
            </Field>
          </div>
          {message ? (
            <p role="alert" className="type-label text-warn">
              {message}
            </p>
          ) : null}
          <p role="status" className="type-label text-muted-foreground">
            {note}
          </p>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteEntry({ entry, money, onDelete }: { entry: PropTransaction; money: (v: number) => string; onDelete?: (id: string) => Promise<ActionResult> }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const what = `${kindLabel(entry.kind).toLowerCase()} of ${money(entry.amount)} on ${dateLabel(entry.occurredOn)}`;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setMessage(null);
          setNote("");
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="icon-sm" aria-label={`Delete the ${what}`} />}>
        <Trash2 aria-hidden strokeWidth={1.5} />
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this {kindLabel(entry.kind).toLowerCase()}?</DialogTitle>
          <DialogDescription>
            {money(entry.amount)} on {dateLabel(entry.occurredOn)}. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        {message ? (
          <p role="alert" className="type-label text-warn">
            {message}
          </p>
        ) : null}
        <p role="status" className="type-label text-muted-foreground">
          {note}
        </p>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              if (!onDelete) return setNote(LAB_NOTE);
              start(async () => {
                const result = await callAction(() => onDelete(entry.id));
                if (result.ok) setOpen(false);
                else setMessage(result.message);
              });
            }}
          >
            <Trash2 aria-hidden strokeWidth={1.5} />
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Fees, resets and payouts for one account (Q95): each total, "Net from the firm", and the list.
 * An archived account shows them read only (Q89). Without actions (the lab) nothing is saved.
 */
export function PropTransactions({
  entries,
  currency,
  readOnly = false,
  sample = false,
  today,
  onAdd,
  onUpdate,
  onDelete,
}: {
  entries: readonly PropTransaction[];
  currency: Currency;
  readOnly?: boolean;
  sample?: boolean;
  /** "YYYY-MM-DD", the default date for a new entry. */
  today: string;
  onAdd?: (draft: PropInput) => Promise<ActionResult>;
  onUpdate?: (id: string, draft: PropInput) => Promise<ActionResult>;
  onDelete?: (id: string) => Promise<ActionResult>;
}) {
  const hidden = usePrivacy();
  const money = (v: number) => (hidden ? MASK : formatMoney(v, CURRENCY_SYMBOL[currency], { signed: false }));
  const totals = propTotals(entries);
  const sorted = [...entries].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
  const net = hidden ? MASK : formatMoney(totals.net, CURRENCY_SYMBOL[currency]);
  return (
    <Section
      id="fees-payouts"
      title="Fees and payouts"
      description={readOnly ? "Archived: shown as recorded. Restore the account to change them." : "Entered by hand. A payout lowers the balance; a reset starts the account again at its base balance; a fee changes neither."}
      action={
        readOnly ? undefined : (
          <EntryDialog
            title="Add fee or payout"
            currency={currency}
            initial={{ kind: "fee", amount: NaN, occurredOn: today, note: "" }}
            onSubmit={onAdd}
            trigger={<Button variant="outline" />}
            triggerContent={
              <>
                <Plus aria-hidden strokeWidth={1.5} />
                Add
              </>
            }
          />
        )
      }
    >
      {sample ? <p className="type-label text-muted-foreground">Sample entries.</p> : null}
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
        {(
          [
            ["Fees", money(totals.fee)],
            ["Resets", money(totals.reset)],
            ["Payouts", money(totals.payout)],
            ["Net from the firm", net],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 border-t border-border pt-2">
            <dt className="type-label text-muted-foreground">{label}</dt>
            <dd className="type-body font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {sorted.length === 0 ? (
        <p className="type-body text-muted-foreground">No fees, resets or payouts yet.</p>
      ) : (
        <Table scrollLabel="Fees, resets and payouts">
          <caption className="sr-only">Fees, resets and payouts</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Note</TableHead>
              {readOnly ? null : <TableHead>Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="tabular-nums">{dateLabel(t.occurredOn)}</TableCell>
                <TableCell>{kindLabel(t.kind)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(t.amount)}</TableCell>
                <TableCell className="max-w-56 whitespace-normal text-muted-foreground">{t.note || "—"}</TableCell>
                {readOnly ? null : (
                  <TableCell>
                    <span className="flex gap-1 max-sm:gap-4 max-sm:p-2 sm:pointer-coarse:gap-5 sm:pointer-coarse:p-2.5">
                      <EntryDialog
                        title={`Edit ${kindLabel(t.kind).toLowerCase()}`}
                        currency={currency}
                        initial={{ kind: t.kind, amount: t.amount, occurredOn: t.occurredOn, note: t.note }}
                        onSubmit={onUpdate ? (draft) => onUpdate(t.id, draft) : undefined}
                        trigger={<Button variant="outline" size="icon-sm" aria-label={`Edit the ${kindLabel(t.kind).toLowerCase()} of ${money(t.amount)} on ${dateLabel(t.occurredOn)}`} />}
                        triggerContent={<Pencil aria-hidden strokeWidth={1.5} />}
                      />
                      <DeleteEntry entry={t} money={money} onDelete={onDelete} />
                    </span>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

