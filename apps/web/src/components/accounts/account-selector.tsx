"use client";

import { Check, ChevronDown } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { ActionResult } from "@/lib/accounts/actions";
import { callAction } from "@/lib/accounts/call-action";
import type { AccountForm } from "@/lib/accounts/model";
import { resolveSelection, selectionLabel, type SelectionValue } from "@/lib/accounts/selection";

export type SelectorAccount = Pick<AccountForm, "id" | "name" | "currency" | "status">;

/**
 * The account selector in the page header (master-plan §5, Phase 2): all accounts, one, or several.
 * Archived accounts sit behind "Show archived". Without `onApply` (the lab) the choice stays on
 * the page and nothing is saved.
 */
export function AccountSelector({
  accounts,
  value,
  onApply,
  defaultOpen = false,
}: {
  accounts: readonly SelectorAccount[];
  value: SelectionValue;
  onApply?: (value: SelectionValue) => Promise<ActionResult>;
  defaultOpen?: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [applied, setApplied] = useState<SelectionValue>(value);
  const [draft, setDraft] = useState<readonly string[]>(value === "all" ? [] : value);
  const [showArchived, setShowArchived] = useState(() => value !== "all" && accounts.some((a) => a.status === "archived" && value.includes(a.id)));
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = selectionLabel(resolveSelection(accounts as AccountForm[], applied));
  const needle = query.trim().toLowerCase();
  const active = accounts.filter((a) => a.status === "active");
  const archived = accounts.filter((a) => a.status === "archived");
  const shownActive = needle ? active.filter((a) => a.name.toLowerCase().includes(needle) || a.currency.toLowerCase().includes(needle)) : active;
  const shownArchived = needle ? archived.filter((a) => a.name.toLowerCase().includes(needle) || a.currency.toLowerCase().includes(needle)) : archived;
  const all = draft.length === 0;

  const toggle = (id: string, on: boolean) => setDraft((d) => (on ? [...d, id] : d.filter((x) => x !== id)));

  const row = (a: SelectorAccount) => (
    <li key={a.id}>
      <label className="type-body flex h-9 cursor-pointer items-center gap-2.5 rounded-sm px-2 hover:bg-raised">
        <Checkbox checked={draft.includes(a.id)} onCheckedChange={(on) => toggle(a.id, Boolean(on))} />
        <span className="min-w-0 flex-1 truncate">{a.name}</span>
        <span className="type-label text-muted-foreground">{a.currency}</span>
      </label>
    </li>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(applied === "all" ? [] : applied);
          setQuery("");
          setMessage(null);
        }
      }}
    >
      <PopoverTrigger render={<Button variant="secondary" data-changed={applied === "all" ? undefined : ""} aria-label={`Accounts: ${label}`} className="max-w-60 justify-between gap-2" />}>
        <span className="min-w-0 truncate">{label}</span>
        <ChevronDown aria-hidden strokeWidth={1.5} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-2">
        <div role="group" aria-labelledby={`${listId}-title`} className="flex flex-col gap-1">
          <PopoverTitle id={`${listId}-title`} className="type-label px-2 pt-1 pb-1 font-normal text-muted-foreground">
            Show figures for
          </PopoverTitle>
          {accounts.length > 8 ? (
            <div className="px-1 pb-1">
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.currentTarget.value)}
                placeholder="Filter accounts…"
                aria-label="Filter accounts"
                className="h-8"
              />
            </div>
          ) : null}
          <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {!needle ? (
              <button
                type="button"
                aria-pressed={all}
                onClick={() => setDraft([])}
                className="type-body flex h-9 shrink-0 items-center gap-2.5 rounded-sm px-2 text-left outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex size-4 items-center justify-center">{all ? <Check aria-hidden strokeWidth={2} className="size-4" /> : null}</span>
                All active accounts
              </button>
            ) : null}
            <ul className="flex flex-col">{shownActive.map(row)}</ul>
            {archived.length ? (
              <>
                <button
                  type="button"
                  aria-expanded={showArchived || Boolean(needle)}
                  aria-controls={`${listId}-archived`}
                  onClick={() => setShowArchived((s) => !s)}
                  className="type-label mt-1 self-start rounded-sm px-2 py-1 text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showArchived ? "Hide archived" : `Show archived (${archived.length})`}
                </button>
                {showArchived || needle ? (
                  <ul id={`${listId}-archived`} className="flex flex-col">
                    {shownArchived.map(row)}
                  </ul>
                ) : null}
              </>
            ) : null}
            {needle && !shownActive.length && !shownArchived.length ? (
              <p className="type-label px-2 py-2 text-muted-foreground">No accounts match &ldquo;{query.trim()}&rdquo;.</p>
            ) : null}
          </div>
        </div>
        {message ? (
          <p role="alert" className="type-label px-2 pt-2 text-warn">
            {message}
          </p>
        ) : null}
        <div className="mt-2 flex justify-end border-t border-border px-1 pt-2">
          <Button
            disabled={pending}
            onClick={() => {
              // Every active account and nothing archived is "all", so a later new account is included too.
              const everyActive = active.length > 0 && active.every((a) => draft.includes(a.id)) && draft.every((id) => active.some((a) => a.id === id));
              const next: SelectionValue = draft.length && !everyActive ? draft : "all";
              if (!onApply) {
                setApplied(next);
                return setOpen(false);
              }
              start(async () => {
                const result = await callAction(() => onApply(next));
                if (result.ok) {
                  setApplied(next);
                  setOpen(false);
                } else setMessage(result.message);
              });
            }}
          >
            {pending ? "Applying…" : "Apply"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
