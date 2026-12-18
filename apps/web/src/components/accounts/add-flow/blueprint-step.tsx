"use client";

import { SYSTEM_BLUEPRINTS, TYPICAL_VALUES_LABEL, type SystemBlueprint } from "@chartemis/core";
import { Check, MoreHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { MyBlueprint } from "@/lib/accounts/blueprint-form";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/view-mode";
import { FlowFrame } from "./frame";
import { blueprintFormRules, mineKey, systemKey, useFlow, useFlowBackend, useFlowStore } from "./store";

const pct = (l: { mode: "pct" | "amount"; value: number } | undefined, symbol: string) => (l ? (l.mode === "pct" ? `${l.value}%` : formatMoney(l.value, symbol, { signed: false })) : null);

/** A blueprint's rules in one short line ("Daily 5% · Max 10% · Target 10% · 4 days"). */
function summary(b: SystemBlueprint | MyBlueprint, symbol: string): string {
  const r = blueprintFormRules(b);
  const parts = [
    r.dailyLoss && `Daily ${pct(r.dailyLoss, symbol)}`,
    r.maxLoss && `Max ${pct(r.maxLoss, symbol)}${r.maxLoss.kind === "trailing" ? " trailing" : ""}`,
    r.profitTarget && `Target ${pct(r.profitTarget, symbol)}`,
    r.minTradingDays !== undefined && `${r.minTradingDays} days`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "No firm rules";
}

function Card({ id, label, description, detail, typical, selected, onSelect, menu }: {
  id: string;
  label: string;
  description: string;
  detail: string;
  typical: boolean;
  selected: boolean;
  onSelect: () => void;
  menu?: React.ReactNode;
}) {
  return (
    <div className={cn("card-surface relative flex flex-col gap-2 p-4 transition-colors", selected && "border-transparent ring-2 ring-foreground")}>
      <button
        type="button"
        aria-pressed={selected}
        id={id}
        onClick={onSelect}
        className="flex flex-col gap-2 rounded-md text-left outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-ring"
      >
        <span className="flex items-center justify-between gap-2 pr-8">
          <span className="type-card-title">{label}</span>
          {selected ? <Check aria-hidden strokeWidth={2} className="size-4 text-foreground" /> : null}
        </span>
        <span className="type-body text-muted-foreground">{description}</span>
        <span className="type-label tabular-nums text-foreground">{detail}</span>
        {typical ? <span className="type-label text-muted-foreground">{TYPICAL_VALUES_LABEL}</span> : null}
      </button>
      {menu ? <div className="absolute top-3 right-3 z-10">{menu}</div> : null}
    </div>
  );
}

/** After a dialog, focus goes back to the card it came from (its menu, or the card when the menu is gone). */
const refocus = (id: string) => requestAnimationFrame(() => (document.getElementById(`blueprint-mine-${id}-menu`) ?? document.getElementById("my-blueprints"))?.focus());

function RenameDialog({ blueprint, onClose }: { blueprint: MyBlueprint; onClose: () => void }) {
  const store = useFlowStore();
  const backend = useFlowBackend();
  const [name, setName] = useState(blueprint.name);
  const [pending, setPending] = useState(false);
  const [refused, setRefused] = useState("");
  const others = useFlow((s) => s.blueprints).filter((b) => b.id !== blueprint.id);
  const problem = !name.trim()
    ? "Give it a name."
    : name.trim().length > 80
      ? "At most 80 characters."
      : others.some((b) => b.name.toLowerCase() === name.trim().toLowerCase())
        ? "You already have a blueprint with this name."
        : refused;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename blueprint</DialogTitle>
          <DialogDescription>Accounts made from it keep their own names.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (problem || pending) return;
            setPending(true);
            void store
              .getState()
              .renameBlueprint(backend, blueprint.id, name)
              .then((r) => {
                setPending(false);
                // A refusal keeps the dialog open and says why.
                if (r.ok) onClose();
                else setRefused(r.message ?? "That didn't rename. Try again.");
              });
          }}
        >
          <label htmlFor="rename-blueprint" className="type-label text-muted-foreground">
            Name
          </label>
          <Input id="rename-blueprint" value={name} onChange={(e) => (setName(e.target.value), setRefused(""))} aria-invalid={problem ? true : undefined} aria-describedby={problem ? "rename-blueprint-problem" : undefined} autoFocus />
          {problem ? (
            <span id="rename-blueprint-problem" className="type-label text-warn">
              {problem}
            </span>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!!problem || pending}>
              {pending ? "Renaming…" : "Rename"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ blueprint, onClose }: { blueprint: MyBlueprint; onClose: () => void }) {
  const store = useFlowStore();
  const backend = useFlowBackend();
  const [pending, setPending] = useState(false);
  const [refused, setRefused] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {blueprint.name}?</DialogTitle>
          <DialogDescription>Only the blueprint goes. Accounts you made from it keep their rules.</DialogDescription>
        </DialogHeader>
        {refused ? (
          <p role="alert" className="type-label text-warn">
            {refused}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} autoFocus>
            Keep it
          </Button>
          {/* Destructive: a neutral outline with a bin icon, after this confirm (Q27). */}
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              setPending(true);
              void store
                .getState()
                .deleteBlueprint(backend, blueprint.id)
                .then((r) => {
                  setPending(false);
                  if (r.ok) onClose();
                  else setRefused(r.message ?? "That didn't delete. Try again.");
                });
            }}
          >
            <Trash2 aria-hidden strokeWidth={1.5} />
            {pending ? "Deleting…" : "Delete blueprint"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Step 1: a blueprint to start from. The system ones fill in typical values; yours, what you saved. */
export function BlueprintStep() {
  const store = useFlowStore();
  const chosen = useFlow((s) => s.chosen);
  const blueprints = useFlow((s) => s.blueprints);
  const [renaming, setRenaming] = useState<MyBlueprint | null>(null);
  const [deleting, setDeleting] = useState<MyBlueprint | null>(null);
  const choose = (key: string) => store.getState().choose(key);

  return (
    <FlowFrame step="blueprint">
      <div role="group" aria-label="Start from" className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {SYSTEM_BLUEPRINTS.map((b) => (
            <Card
              key={b.key}
              id={`blueprint-${b.key}`}
              label={b.label}
              description={b.description}
              detail={summary(b, "$")}
              typical={b.typical}
              selected={chosen === systemKey(b)}
              onSelect={() => choose(systemKey(b))}
            />
          ))}
        </div>
        <section aria-labelledby="my-blueprints" className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h3 id="my-blueprints" tabIndex={-1} className="type-card-title outline-none">
              My blueprints
            </h3>
            <p className="type-label text-muted-foreground">Save any account as a blueprint from its page, with Save as blueprint.</p>
          </div>
          {blueprints.length ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {blueprints.map((b) => (
                <Card
                  key={b.id}
                  id={`blueprint-mine-${b.id}`}
                  label={b.name}
                  description={[b.firm, `${CURRENCY_SYMBOL[b.currency]}${b.size >= 1000 && b.size % 1000 === 0 ? `${b.size / 1000}k` : b.size.toLocaleString("en-US")}`].filter(Boolean).join(" · ")}
                  detail={summary(b, CURRENCY_SYMBOL[b.currency])}
                  typical={false}
                  selected={chosen === mineKey(b)}
                  onSelect={() => choose(mineKey(b))}
                  menu={
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button id={`blueprint-mine-${b.id}-menu`} variant="ghost" size="icon" aria-label={`More for ${b.name}`} />}>
                        <MoreHorizontal aria-hidden strokeWidth={1.5} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setRenaming(b)}>Rename</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setDeleting(b)}>Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                />
              ))}
            </div>
          ) : (
            <p className="type-body text-muted-foreground">None yet.</p>
          )}
        </section>
      </div>
      {renaming ? <RenameDialog blueprint={renaming} onClose={() => (setRenaming(null), refocus(renaming.id))} /> : null}
      {deleting ? <DeleteDialog blueprint={deleting} onClose={() => (setDeleting(null), refocus(deleting.id))} /> : null}
    </FlowFrame>
  );
}
