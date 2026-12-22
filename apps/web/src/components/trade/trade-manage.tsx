"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { RemoveTradeResult } from "@/lib/trades/actions";
import { TradeRemovedContext } from "./trade-removed";

export type RemoveTradeAction = (id: unknown, removed: unknown, rev: unknown) => Promise<RemoveTradeResult>;

/**
 * Edit and Remove on a live trade's page (audit 9 Dec 2026, P0-1). Edit only shows for a trade typed by
 * hand (an imported trade keeps its file's fills; its stop is set at grading). Remove asks first, then
 * keeps the page with Restore: the trade leaves every figure until it is brought back.
 */
export function TradeManage({ id, rev, editHref, remove }: { id: string; rev: number; editHref: string | null; remove: RemoveTradeAction }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removedRev, setRemovedRev] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const binRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const tellPage = use(TradeRemovedContext);
  // Focus moves into the question when it opens: Cancel, the safe default (ui-reviewer).
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);
  const cancel = () => {
    setConfirming(false);
    setError(null);
    requestAnimationFrame(() => binRef.current?.focus());
  };

  const doRemove = async () => {
    setBusy(true);
    setError(null);
    const res = await remove(id, true, rev);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setConfirming(false);
    setRemovedRev(res.rev);
    tellPage?.(true);
    requestAnimationFrame(() => restoreRef.current?.focus());
  };

  const doRestore = async () => {
    if (removedRev === null) return;
    setBusy(true);
    setError(null);
    const res = await remove(id, false, removedRev);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setRemovedRev(null);
    tellPage?.(false);
    // The page's rev is now older than the trade's: reload it, so Edit and a second Remove use the new one.
    router.refresh();
  };

  if (removedRev !== null) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p className="type-label" role="status">
          Trade removed. It&apos;s left out of every figure.
        </p>
        <Button ref={restoreRef} type="button" variant="outline" disabled={busy} onClick={() => void doRestore()}>
          {busy ? "Restoring…" : "Restore"}
        </Button>
        {error ? (
          <p className="type-label text-warn" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {editHref ? (
        <Link href={editHref as Route} className={buttonVariants({ variant: "outline" })}>
          <Pencil aria-hidden className="size-4" strokeWidth={1.5} />
          Edit
          <span className="sr-only"> this trade</span>
        </Link>
      ) : null}
      {confirming ? (
        <span
          role="group"
          aria-label="Remove this trade?"
          className="inline-flex items-center gap-2"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !busy) {
              e.preventDefault();
              cancel();
            }
          }}
        >
          <span className="type-label">Remove this trade?</span>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void doRemove()}>
            <Trash2 aria-hidden className="size-4" strokeWidth={1.5} />
            {busy ? "Removing…" : "Remove"}
          </Button>
          <Button ref={cancelRef} type="button" variant="ghost" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
        </span>
      ) : (
        <Button
          ref={binRef}
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Remove this trade"
          title="Remove this trade"
          className="text-muted-foreground hover:text-foreground"
          onClick={() => {
            setConfirming(true);
            setError(null);
          }}
        >
          <Trash2 aria-hidden className="size-4" strokeWidth={1.5} />
        </Button>
      )}
      {error ? (
        <p className="type-label text-warn" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
