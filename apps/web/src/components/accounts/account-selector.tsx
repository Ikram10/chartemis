"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";
import { useScreenAccountSelection } from "@/components/shell/header-account-slot";
import { usePremiumDesign } from "@/components/shell/use-premium-design";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { ActionResult } from "@/lib/accounts/actions";
import { callAction } from "@/lib/accounts/call-action";
import type { AccountForm, Currency } from "@/lib/accounts/model";
import { resolveSelection, selectionLabel, type SelectionValue } from "@/lib/accounts/selection";
import { cn } from "@/lib/utils";
import { useViewMode } from "@/lib/view-mode";
import { accountDisplayMeta, type SelectorAccountMeta } from "./account-meta";

export type SelectorAccount = SelectorAccountMeta;

/**
 * The account selector (master-plan §5, Phase 2): all accounts, one, or several.
 * Archived accounts sit behind "Show archived". Without `onApply` (the lab) the choice stays on
 * the page and nothing is saved. Under V3B (`placement="header"` + Premium), renders the compact
 * 32px global header trigger, deduplicated metadata hierarchy, Privacy masking and explicit Cancel.
 */
export function AccountSelector({
  accounts,
  value,
  onApply,
  onSelect,
  defaultOpen = false,
  placement = "inline",
}: {
  accounts: readonly SelectorAccount[];
  value: SelectionValue;
  onApply?: (value: SelectionValue) => Promise<ActionResult>;
  /** Fixture-only callback fired when a selection is applied in the lab (never persists cookies or hits the server). */
  onSelect?: (value: SelectionValue) => void;
  defaultOpen?: boolean;
  /** Enriched V3B presentation applies explicitly to global header selectors (`placement="header"`). */
  placement?: "header" | "inline";
}) {
  const listId = useId();
  const premium = usePremiumDesign();
  const enriched = premium && placement === "header";
  const privacy = useViewMode((s) => s.mode === "privacy");
  const screenSlot = useScreenAccountSelection();

  const [open, setOpen] = useState(defaultOpen);
  const [applied, setApplied] = useState<SelectionValue>(value);
  // Preserve applied fixture selection across Premium switch toggles within the same AppShell screen.
  const effectiveApplied: SelectionValue = onApply || onSelect
    ? value
    : screenSlot.selection !== null
      ? screenSlot.selection
      : applied;

  const [draft, setDraft] = useState<readonly string[]>(effectiveApplied === "all" ? [] : effectiveApplied);
  const [showArchived, setShowArchived] = useState(
    () => effectiveApplied !== "all" && accounts.some((a) => a.status === "archived" && effectiveApplied.includes(a.id)),
  );
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const resolved = resolveSelection(accounts as AccountForm[], effectiveApplied);
  const resolvedCurrencies = [...new Set(resolved.accounts.map((a) => a.currency))] as Currency[];
  const resolvedCurrenciesKey = resolvedCurrencies.join(",");
  const { setResolved } = screenSlot;

  useEffect(() => {
    if (!enriched || onApply) return;
    setResolved({
      currency: resolved.currency,
      currencies: resolvedCurrenciesKey ? (resolvedCurrenciesKey.split(",") as Currency[]) : [],
    });
    return () => setResolved(null);
  }, [enriched, onApply, resolved.currency, resolvedCurrenciesKey, setResolved]);

  const label = selectionLabel(resolved);
  const singleSelected = !resolved.all && resolved.accounts.length === 1 ? (resolved.accounts[0] as SelectorAccount) : null;
  const singleMeta = singleSelected ? accountDisplayMeta(singleSelected, privacy) : null;
  const isMixed = resolved.currency === "mixed";
  const allChosenArchived = !resolved.all && resolved.accounts.length > 0 && resolved.accounts.every((a) => a.status === "archived");

  const needle = query.trim().toLowerCase();
  const active = accounts.filter((a) => a.status === "active");
  const archived = accounts.filter((a) => a.status === "archived");
  const matchesQuery = (a: SelectorAccount) =>
    a.name.toLowerCase().includes(needle) ||
    a.currency.toLowerCase().includes(needle) ||
    (enriched && ((a.stage?.toLowerCase().includes(needle) ?? false) || (a.typeLabel?.toLowerCase().includes(needle) ?? false)));
  const shownActive = needle ? active.filter(matchesQuery) : active;
  const shownArchived = needle ? archived.filter(matchesQuery) : archived;
  const all = draft.length === 0;

  const toggle = (id: string, on: boolean) => setDraft((d) => (on ? [...d, id] : d.filter((x) => x !== id)));

  const discardAndClose = () => {
    setDraft(effectiveApplied === "all" ? [] : effectiveApplied);
    setQuery("");
    setMessage(null);
    setOpen(false);
  };

  const applySelection = () => {
    // Every active account and nothing archived is "all", so a later new account is included too.
    const everyActive =
      active.length > 0 &&
      active.every((a) => draft.includes(a.id)) &&
      draft.every((id) => active.some((a) => a.id === id));
    const next: SelectionValue = draft.length && !everyActive ? draft : "all";
    if (!onApply) {
      setApplied(next);
      screenSlot.setSelection(next);
      onSelect?.(next);
      return setOpen(false);
    }
    start(async () => {
      const result = await callAction(() => onApply(next));
      if (result.ok) {
        // The refreshed server selection is authoritative, including stale or archived IDs.
        setOpen(false);
      } else setMessage(result.message);
    });
  };

  const row = (a: SelectorAccount) => {
    if (!enriched) {
      return (
        <li key={a.id}>
          <label className="type-body flex h-9 cursor-pointer items-center gap-2.5 rounded-sm px-2 hover:bg-raised">
            <Checkbox checked={draft.includes(a.id)} onCheckedChange={(on) => toggle(a.id, Boolean(on))} />
            <span className="min-w-0 flex-1 truncate">{a.name}</span>
            <span className="type-label text-muted-foreground">{a.currency}</span>
          </label>
        </li>
      );
    }
    const meta = accountDisplayMeta(a, privacy);
    const subParts = [meta.stageOrType, meta.sizeText, meta.scaledText].filter(Boolean);
    return (
      <li key={a.id}>
        <label
          title={meta.summary}
          className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-(--ct-state-hover) pointer-coarse:min-h-11"
        >
          <Checkbox checked={draft.includes(a.id)} onCheckedChange={(on) => toggle(a.id, Boolean(on))} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm leading-5 font-medium text-foreground">{a.name}</span>
            {subParts.length ? (
              <span className="truncate text-[12px] leading-4 text-muted-foreground tabular-nums">{subParts.join(" · ")}</span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {a.status === "archived" ? (
              <span className="rounded bg-raised px-1.5 py-0.5 text-[11px] leading-none font-medium text-muted-foreground">
                Archived
              </span>
            ) : null}
            <span className="type-label text-muted-foreground">{a.currency}</span>
          </span>
        </label>
      </li>
    );
  };

  const triggerAriaLabel = enriched
    ? singleMeta
      ? `Accounts: ${singleMeta.summary}`
      : `Accounts: ${label}${isMixed ? " · Mixed currency" : ""}${allChosenArchived ? " · Archived" : ""}`
    : `Accounts: ${label}`;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(effectiveApplied === "all" ? [] : effectiveApplied);
          setQuery("");
          setMessage(null);
        } else {
          // Escape or outside click discards unapplied draft edits.
          setDraft(effectiveApplied === "all" ? [] : effectiveApplied);
          setQuery("");
          setMessage(null);
        }
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="secondary"
            data-changed={effectiveApplied === "all" ? undefined : ""}
            data-slot="account-selector-trigger"
            aria-label={triggerAriaLabel}
            title={enriched ? triggerAriaLabel : undefined}
            className={
              enriched
                ? "relative h-8 max-w-full justify-between gap-1.5 px-2.5 text-[13px] font-medium max-md:w-full max-sm:min-h-0 max-sm:min-w-0 pointer-coarse:min-h-0 pointer-coarse:min-w-0 md:max-w-[180px] lg:max-w-[260px] max-md:after:absolute max-md:after:-inset-y-[7px] max-md:after:-inset-x-px pointer-coarse:after:absolute pointer-coarse:after:-inset-y-[7px] pointer-coarse:after:-inset-x-px"
                : "max-w-60 justify-between gap-2"
            }
          />
        }
      >
        <span className="min-w-0 truncate">{label}</span>
        {enriched && isMixed ? (
          <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-[11px] leading-none font-medium text-muted-foreground">
            Mixed
          </span>
        ) : null}
        {enriched && allChosenArchived ? (
          <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-[11px] leading-none font-medium text-muted-foreground">
            Archived
          </span>
        ) : null}
        <ChevronDown aria-hidden strokeWidth={1.5} className={enriched ? "shrink-0" : undefined} />
      </PopoverTrigger>
      <PopoverContent
        align={enriched ? "start" : "end"}
        collisionPadding={enriched ? 16 : undefined}
        className={enriched ? "w-80 max-w-[calc(100vw-2rem)] border border-hairline p-2 shadow-pop" : "w-80 p-2"}
      >
        <div role="group" aria-labelledby={`${listId}-title`} className="flex flex-col gap-1">
          {enriched ? (
            <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-1">
              <PopoverTitle id={`${listId}-title`} className="type-label font-normal text-muted-foreground">
                Show figures for
              </PopoverTitle>
              <span className="type-micro text-muted-foreground tabular-nums">
                {all ? "All active" : `${draft.length} selected`}
              </span>
            </div>
          ) : (
            <PopoverTitle id={`${listId}-title`} className="type-label px-2 pt-1 pb-1 font-normal text-muted-foreground">
              Show figures for
            </PopoverTitle>
          )}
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
                className={cn(
                  "type-body flex shrink-0 items-center gap-2.5 px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  enriched
                    ? "min-h-10 rounded-md font-medium hover:bg-(--ct-state-hover) pointer-coarse:min-h-11"
                    : "h-9 rounded-sm hover:bg-raised",
                )}
              >
                <span className="flex size-4 items-center justify-center">{all ? <Check aria-hidden strokeWidth={2} className="size-4" /> : null}</span>
                All active accounts
              </button>
            ) : null}
            <ul className={enriched ? "flex flex-col gap-0.5" : "flex flex-col"}>{shownActive.map(row)}</ul>
            {archived.length ? (
              <>
                <button
                  type="button"
                  aria-expanded={showArchived || Boolean(needle)}
                  aria-controls={`${listId}-archived`}
                  onClick={() => setShowArchived((s) => !s)}
                  className={
                    enriched
                      ? "type-label mt-1 inline-flex min-h-9 self-start items-center rounded-sm px-2 py-1.5 text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
                      : "type-label mt-1 self-start rounded-sm px-2 py-1 text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  }
                >
                  {showArchived ? "Hide archived" : `Show archived (${archived.length})`}
                </button>
                {showArchived || needle ? (
                  <ul id={`${listId}-archived`} className={enriched ? "flex flex-col gap-0.5" : "flex flex-col"}>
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
        <div className={enriched ? "mt-2 flex items-center justify-end gap-2 border-t border-hairline px-1 pt-2" : "mt-2 flex justify-end border-t border-border px-1 pt-2"}>
          {enriched ? (
            <Button variant="secondary" disabled={pending} onClick={discardAndClose}>
              Cancel
            </Button>
          ) : null}
          <Button disabled={pending} onClick={applySelection}>
            {pending ? "Applying…" : "Apply"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
