"use client";

import { Archive, ArchiveRestore, Info, Pencil, Plus } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ActionResult, AddTypeResult } from "@/lib/accounts/actions";
import { callAction } from "@/lib/accounts/call-action";
import type { AccountTypeOption } from "@/lib/accounts/model";
import { Field, LAB_NOTE, Section } from "./form-parts";

/**
 * Archive or restore one account, after a confirm step. Accounts are never deleted. The action
 * comes in as a prop, so a lab page holds no path to the database.
 */
export function ArchiveControl({
  id,
  name,
  status,
  onSetStatus,
}: {
  id: string;
  name: string;
  status: "active" | "archived";
  onSetStatus?: (id: string, status: "active" | "archived") => Promise<ActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const archiving = status === "active";
  const verb = archiving ? "Archive" : "Restore";
  const Icon = archiving ? Archive : ArchiveRestore;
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
      <DialogTrigger render={<Button variant="outline" size="sm" aria-label={`${verb} ${name}`} />}>
        <Icon aria-hidden strokeWidth={1.5} />
        {verb}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {verb} {name}?
          </DialogTitle>
          <DialogDescription>{archiving ? "It leaves your active accounts. Nothing is deleted, and you can restore it at any time." : "It returns to your active accounts."}</DialogDescription>
        </DialogHeader>
        {message ? (
          <p role="alert" className="type-label text-ochre">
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
              if (!onSetStatus) return setNote(LAB_NOTE);
              start(async () => {
                const result = await callAction(() => onSetStatus(id, archiving ? "archived" : "active"));
                if (result.ok) setOpen(false);
                else setMessage(result.message);
              });
            }}
          >
            <Icon aria-hidden strokeWidth={1.5} />
            {pending ? "Working…" : verb}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RenameType({ type, onRename }: { type: AccountTypeOption; onRename?: (id: string, name: string) => Promise<ActionResult> }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(type.name);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setName(type.name);
          setMessage(null);
          setNote("");
        }
      }}
    >
      <DialogTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`Rename ${type.name}`} />}>
        <Pencil aria-hidden strokeWidth={1.5} />
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rename {type.name}</DialogTitle>
          <DialogDescription>Accounts of this type keep it under the new name.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!onRename) return setNote(LAB_NOTE);
            start(async () => {
              const result = await callAction(() => onRename(type.id, name));
              if (result.ok) setOpen(false);
              else setMessage(result.message);
            });
          }}
        >
          <Field id={inputId} label="Name" issue={message ? { field: "name", level: "error", message } : undefined}>
            <Input
              id={inputId}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setMessage(null);
              }}
              className="h-9"
            />
          </Field>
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

/** The account types, with a way to add and rename your own (master-plan §1: dynamic types). */
export function AccountTypes({
  types,
  onAdd,
  onRename,
}: {
  types: readonly AccountTypeOption[];
  onAdd?: (name: string, isBacktest: boolean) => Promise<AddTypeResult>;
  onRename?: (id: string, name: string) => Promise<ActionResult>;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [backtest, setBacktest] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  return (
    <Section id="account-types" title="Account types" description="Your account types. Rename any, or add your own.">
      <ul className="flex flex-wrap gap-2">
        {types.map((t) => (
          <li key={t.id} className="type-label inline-flex h-7 items-center gap-1 rounded-sm bg-raised pr-0.5 pl-2.5">
            {t.name}
            {t.isBacktest && t.name.toLowerCase() !== "backtest" ? <span className="text-muted-foreground">· backtest</span> : null}
            <RenameType type={t} onRename={onRename} />
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-start gap-3 border-t border-border pt-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setMessage(null);
          setStatus("");
          if (!onAdd) return setStatus(LAB_NOTE);
          const added = name.trim();
          start(async () => {
            const result = await callAction(() => onAdd(name, backtest));
            if (result.ok) {
              setName("");
              setBacktest(false);
              setStatus(`Added ${added}.`);
            } else {
              setMessage(result.message);
              inputRef.current?.focus();
            }
          });
        }}
      >
        <Field id={inputId} label="New type" className="min-w-48 flex-1" issue={message ? { field: "name", level: "error", message } : undefined}>
          <Input
            ref={inputRef}
            id={inputId}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setMessage(null);
              setStatus("");
            }}
            className="h-9"
          />
        </Field>
        <span className="mt-[22px] flex h-9 items-center gap-2">
          <label className="type-label flex items-center gap-2 text-muted-foreground">
            Backtest
            <Switch checked={backtest} onCheckedChange={setBacktest} aria-label="This type is for backtesting" />
          </label>
          <BacktestInfo />
        </span>
        <Button type="submit" size="lg" variant="outline" disabled={pending} className="mt-[22px]">
          <Plus aria-hidden strokeWidth={1.5} />
          {pending ? "Adding…" : "Add type"}
        </Button>
        <span role="status" className="type-label w-full text-muted-foreground">
          {status}
        </span>
      </form>
    </Section>
  );
}

/** What marking a type as backtest does. */
function BacktestInfo() {
  return (
    <Tooltip>
      <TooltipTrigger aria-label="About backtest types" className="rounded-full text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Info aria-hidden strokeWidth={1.5} className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-64">Accounts of a backtest type hold backtest trades. Their results are kept apart from your live statistics.</TooltipContent>
    </Tooltip>
  );
}

/** "+ Add custom type" beside the form's Type field. The new type is selected once it is added. */
export function AddTypeDialog({ onAdd, onAdded }: { onAdd?: (name: string, isBacktest: boolean) => Promise<AddTypeResult>; onAdded: (id: string) => void }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [backtest, setBacktest] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setName("");
          setBacktest(false);
          setMessage(null);
          setNote("");
        }
      }}
    >
      <DialogTrigger render={<Button type="button" variant="ghost" size="sm" className="self-start px-1 text-muted-foreground hover:text-foreground" />}>
        <Plus aria-hidden strokeWidth={1.5} />
        Add custom type
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add custom type</DialogTitle>
          <DialogDescription>It joins your account types and is selected for this account.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!onAdd) return setNote(LAB_NOTE);
            start(async () => {
              const result = await callAction(() => onAdd(name, backtest));
              if (result.ok) {
                onAdded(result.id);
                setOpen(false);
              } else setMessage(result.message);
            });
          }}
        >
          <Field id={inputId} label="Name" required issue={message ? { field: "name", level: "error", message } : undefined}>
            <Input
              id={inputId}
              value={name}
              placeholder="e.g. Funded · Phase 2"
              onChange={(e) => {
                setName(e.target.value);
                setMessage(null);
              }}
              className="h-9"
            />
          </Field>
          <span className="flex items-center gap-2">
            <label className="type-label flex items-center gap-2 text-muted-foreground">
              Backtest
              <Switch checked={backtest} onCheckedChange={setBacktest} aria-label="This type is for backtesting" />
            </label>
            <BacktestInfo />
          </span>
          <p role="status" className="type-label text-muted-foreground">
            {note}
          </p>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add type"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
