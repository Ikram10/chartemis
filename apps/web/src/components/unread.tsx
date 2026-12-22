"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/utils";

/**
 * A part of a page whose data couldn't be read (readiness plan 1.4): one plain line in its place, never
 * a missing card, a zero or a figure that might be wrong. Try again reads the page's data once more.
 */
export function Unread({ what, detail, card = false, className }: { what: string; detail?: string; card?: boolean; className?: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <p role="status" className={cn("type-body text-muted-foreground", card && "card-surface p-5", className)}>
      {what} couldn&apos;t be read.{detail ? ` ${detail}` : ""}{" "}
      <button
        type="button"
        disabled={busy}
        onClick={() => start(() => router.refresh())}
        className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {busy ? "Trying again…" : "Try again"}
      </button>
    </p>
  );
}
