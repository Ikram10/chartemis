"use client";

/**
 * Confirm all shown (premium plan D4): on Trades filtered to unconfirmed stops, the stops shown are
 * listed first and saved only from that list. A stop that looks moved, or wasn't checked, is never in
 * it. Confirming changes no figure and no saved grade.
 */
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatR } from "@/lib/format";
import type { ConfirmStopsResult } from "@/lib/trades/stop-actions";

export interface ShownStop {
  readonly id: string;
  readonly rev: number;
  readonly label: string;
  readonly entry: number;
  readonly stop: number;
  readonly r: number | null;
}

const s = (n: number) => (n === 1 ? "stop" : "stops");

export function ConfirmShownStops({ ready, moved, unchecked, blocked, confirm }: { ready: readonly ShownStop[]; moved: number; unchecked: number; blocked: number; confirm: (list: { id: string; rev: number }[]) => Promise<ConfirmStopsResult> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; warn: boolean } | null>(null);

  const save = async () => {
    setBusy(true);
    const asked = ready.length;
    let res: ConfirmStopsResult;
    try {
      res = await confirm(ready.map((r) => ({ id: r.id, rev: r.rev })));
    } catch {
      res = { ok: false, confirmed: 0, message: "That didn't work. Check your connection, then reload to see which stops were confirmed." };
    }
    setBusy(false);
    setOpen(false);
    const missed = asked - res.confirmed;
    setResult(
      res.ok
        ? { text: `${res.confirmed} ${s(res.confirmed)} confirmed.${missed ? ` ${missed} changed since this list was read, so ${missed === 1 ? "it was" : "they were"} left unconfirmed.` : ""}`, warn: missed > 0 }
        : { text: `${res.confirmed ? `${res.confirmed} ${s(res.confirmed)} confirmed, then it stopped. ` : ""}${res.message}`, warn: true },
    );
    router.refresh();
  };

  return (
    <section aria-label="Unconfirmed stops" className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="type-body">
          {ready.length ? `${ready.length} unconfirmed ${s(ready.length)} in these filters ${ready.length === 1 ? "doesn't" : "don't"} look moved.` : "No stop in these filters can be confirmed together."}
        </p>
        {moved || unchecked || blocked ? (
          <p className="type-label text-muted-foreground">
            Left out:{" "}
            {[moved ? `${moved} that ${moved === 1 ? "looks" : "look"} moved` : null, unchecked ? `${unchecked} older, not checked` : null, blocked ? `${blocked} with no R or on an archived account` : null].filter(Boolean).join(", ")}.
            {moved ? (
              <>
                {" "}
                <Link href={"/trades/stops" as Route} className="text-foreground underline underline-offset-2 hover:no-underline">
                  Check stops
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
        <p role="status" className={result?.warn ? "type-label text-warn" : "type-label"}>
          {result?.text}
        </p>
      </div>
      {ready.length ? (
        <Button type="button" variant="outline" onClick={() => setOpen(true)} disabled={busy}>
          {ready.length === 1 ? "Confirm 1 stop" : `Confirm all ${ready.length}`}
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Confirm {ready.length} {s(ready.length)}?
            </DialogTitle>
            <DialogDescription>Each is marked as the stop the trade opened with, and isn&apos;t asked about again. No figure and no saved grade changes.</DialogDescription>
          </DialogHeader>
          {/* Focusable, so a long list scrolls from the keyboard. */}
          <div tabIndex={0} role="region" aria-label="Stops to confirm" className="max-h-80 overflow-y-auto rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ul className="flex flex-col divide-y divide-border">
              {ready.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
                  <span className="type-body">{r.label}</span>
                  <span className="type-label text-muted-foreground tabular-nums">
                    Entry <span className="font-mono text-foreground">{r.entry}</span> · Stop <span className="font-mono text-foreground">{r.stop}</span>
                    {r.r === null ? "" : ` · ${formatR(r.r)}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" disabled={busy} />}>Cancel</DialogClose>
            <Button onClick={save} disabled={busy}>
              {busy ? "Confirming…" : `Confirm ${ready.length} ${s(ready.length)}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
