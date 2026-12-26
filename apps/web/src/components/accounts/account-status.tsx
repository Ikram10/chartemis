"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useEffect, useRef, useState } from "react";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { Unread } from "@/components/unread";
import { Section, usePrivacy } from "@/components/settings/form-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ChallengeView } from "@/lib/accounts/challenge";
import { CURRENCY_SYMBOL, type AccountForm } from "@/lib/accounts/model";
import { ruleSentences } from "@/lib/accounts/sentences";
import { leftToday } from "@/lib/today/today";
import { formatMoney, MASK } from "@/lib/view-mode";

export type SaveBlueprintResult = { readonly ok: boolean; readonly message?: string };

function SaveBlueprintDialog({ account, taken, onSave, onClose }: { account: AccountForm; taken: readonly string[]; onSave: (name: string) => Promise<SaveBlueprintResult>; onClose: (saved?: string) => void }) {
  const [name, setName] = useState(account.name.replace(/\s*·\s*(Phase \d|Funded).*$/i, "").trim() || account.name);
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const invalid = !name.trim()
    ? "Give the blueprint a name."
    : name.trim().length > 80
      ? "At most 80 characters."
      : taken.some((t) => t.toLowerCase() === name.trim().toLowerCase())
        ? "You already have a blueprint with this name."
        : "";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save as blueprint</DialogTitle>
          <DialogDescription>Keeps this account&apos;s type, firm, currency, size and rules for your next account. Not its name or dates.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (invalid) return setProblem(invalid);
            setSaving(true);
            const result = await onSave(name.trim());
            setSaving(false);
            if (result.ok) onClose(name.trim());
            else setProblem(result.message ?? "That didn't save. Try again.");
          }}
        >
          <label htmlFor="blueprint-name" className="type-label text-muted-foreground">
            Blueprint name
          </label>
          <Input id="blueprint-name" value={name} onChange={(e) => (setName(e.target.value), setProblem(""))} aria-invalid={problem ? true : undefined} aria-describedby={problem ? "blueprint-name-problem" : undefined} autoFocus />
          {problem ? (
            <span id="blueprint-name-problem" className="type-label text-warn">
              {problem}
            </span>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onClose()}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save blueprint"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The account page opens on its status (3R-ii-b, UX review A6, A9): the challenge card with what
 * is left today, the firm's rules as sentences, and the account's actions. Edit opens the form.
 */
export function AccountStatus({
  account,
  subtitle,
  view,
  editHref,
  promoteHref,
  onSaveBlueprint,
  note,
  canPromote,
  blueprintNames,
  noTrades = false,
  notice,
  riskHref,
  riskNotSet,
  dailyStopPct,
}: {
  account: AccountForm;
  subtitle: string;
  /** Null when no firm rules apply; "unread" when the trades behind it couldn't be read. */
  view: ChallengeView | "unread" | null;
  editHref: Route;
  promoteHref: Route;
  onSaveBlueprint: (name: string) => Promise<SaveBlueprintResult>;
  /** The lab's "nothing is saved" line, or a fixture note. */
  note?: string;
  /** Promote is for prop accounts only (a challenge or funded account). */
  canPromote: boolean;
  /** Your blueprints' names, so a second one with the same name is refused. */
  blueprintNames: readonly string[];
  /** No trades yet: the card says the limits are measured from the base balance. */
  noTrades?: boolean;
  /** What just happened ("… created", "… created; … archived"), shown and focused on arrival. */
  notice?: string;
  riskHref?: Route;
  riskNotSet?: boolean;
  /** Your own daily stop % (Settings → Risk); null when it is off. */
  dailyStopPct: number | null;
}) {
  const hidden = usePrivacy();
  const [saving, setSaving] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [names, setNames] = useState(blueprintNames);
  const saveButton = useRef<HTMLButtonElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);
  // The challenge is passed when the target is reached and the minimum days are met: Promote becomes the next step.
  const now = view === "unread" ? null : view;
  const passed = !!now?.target?.reached && (now.tradingDays ? now.tradingDays.met : true);
  const money = (n: number) => (hidden ? MASK : formatMoney(n, CURRENCY_SYMBOL[account.currency], { signed: false }));
  const sentences = ruleSentences(account, money);

  return (
    <div className="flex flex-col gap-6">
      {notice ? (
        <p ref={noticeRef} tabIndex={-1} role="status" className="type-body font-medium text-foreground outline-none">
          {notice}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          {passed && canPromote ? <p className="type-body font-medium text-laurel">Target reached and minimum days met: ready to promote.</p> : null}
          <p className="type-label text-muted-foreground">{note ?? (view === null ? "Each backtest session runs on its own balance, from this account's base balance." : view === "unread" ? "" : noTrades ? "Status before any trade: the limits are measured from the base balance." : "Status now, from your closed trades, payouts and resets.")}</p>
        </div>
        {account.status === "archived" ? (
          <p className="type-label text-muted-foreground">Archived: it can be renamed or restored, nothing else.</p>
        ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Link href={editHref} className={buttonVariants({ variant: "secondary" })}>
            Edit
          </Link>
          <Button ref={saveButton} variant="secondary" onClick={() => setSaving(true)}>
            Save as blueprint
          </Button>
          {canPromote ? (
            <Link href={promoteHref} className={buttonVariants({ variant: passed ? "default" : "secondary" })}>
              Promote
            </Link>
          ) : null}
        </div>
        )}
      </div>
      {/* Always mounted, beside the actions, so the confirmation is seen and announced. */}
      <p role="status" className={announcement ? "type-label -mt-3 text-muted-foreground" : "sr-only"}>
        {announcement}
      </p>

      {view === "unread" ? <Unread card what="This account's balance and limits" /> : null}
      {/* With no firm rules, your own daily stop still says what can be lost today, as on Today. */}
      {!now || (now.empty && !leftToday(now, dailyStopPct)) ? null : <ChallengeCard name={account.name} subtitle={subtitle} currency={account.currency} view={now} hero="page" showHeader={false} noTrades={noTrades} riskHref={riskHref} riskNotSet={riskNotSet} dailyStopPct={dailyStopPct} />}

      <Section id="firm-rules" title="The firm's rules" description={account.rules.source ? `From ${account.rules.source}.` : "As you entered them."}>
        {sentences.length ? (
          <ul className="type-body flex list-disc flex-col gap-2 pl-5 tabular-nums">
            {sentences.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        ) : (
          <p className="type-body text-muted-foreground">
            No firm rules: only your own risk rules apply.{" "}
            {account.status === "archived" ? null : (
              <Link href={editHref} className="text-foreground underline underline-offset-4">
                Add the firm&apos;s rules
              </Link>
            )}
          </p>
        )}
        <p className="type-label text-muted-foreground">A trade within ±{account.breakevenR}R counts as breakeven.</p>
      </Section>

      {saving ? (
        <SaveBlueprintDialog
          account={account}
          taken={names}
          onSave={onSaveBlueprint}
          onClose={(saved) => {
            setSaving(false);
            if (saved) {
              setNames((n) => [...n, saved]);
              setAnnouncement(`Saved as the blueprint ${saved}. It is under My blueprints in Add account.`);
            }
            requestAnimationFrame(() => saveButton.current?.focus());
          }}
        />
      ) : null}
    </div>
  );
}
