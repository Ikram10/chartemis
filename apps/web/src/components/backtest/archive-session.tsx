"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SessionResult } from "@/lib/backtest/actions";

/**
 * Archive a session (no new trades, no edits; its trades stay and can still be graded) or restore it.
 * Archiving asks first; restoring doesn't (Q27: nothing is lost either way).
 */
export function ArchiveSession({ id, rev, archived, act }: { id: string; rev: number; archived: boolean; act: (id: unknown, archived: unknown, rev: unknown) => Promise<SessionResult> }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const main = useRef<HTMLButtonElement>(null);
  // Back to the Archive / Restore button once the confirm closes, so keyboard users keep their place.
  const close = () => {
    setAsking(false);
    requestAnimationFrame(() => main.current?.focus());
  };
  const run = () =>
    start(async () => {
      const res = await act(id, !archived, rev);
      close();
      if (res.ok) {
        setMessage(archived ? "Restored." : "Archived.");
        router.refresh();
      } else setMessage(res.message);
    });
  return (
    <span className="flex flex-wrap items-center gap-2" onKeyDown={(e) => {
        if (asking && e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}>
      {asking ? (
        <>
          <span className="type-label text-muted-foreground">Archive this session? It takes no new trades until restored.</span>
          <Button size="sm" variant="outline" onClick={run} disabled={pending}>
            {pending ? "Archiving…" : "Archive"}
          </Button>
          <Button size="sm" variant="ghost" onClick={close} disabled={pending} autoFocus>
            Keep it
          </Button>
        </>
      ) : (
        <Button ref={main} size="sm" variant="outline" onClick={() => (archived ? run() : setAsking(true))} disabled={pending}>
          {archived ? (pending ? "Restoring…" : "Restore") : "Archive"}
        </Button>
      )}
      {message ? (
        <span className={cn("type-label", message === "Archived." || message === "Restored." ? "text-muted-foreground" : "text-ochre")} role="status">
          {message}
        </span>
      ) : null}
    </span>
  );
}
