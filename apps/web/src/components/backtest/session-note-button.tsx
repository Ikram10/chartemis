"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { CreatedResult } from "@/lib/notebook/actions";

/** Opens the session's note in the Notebook (Backtesting), making it the first time. */
export function SessionNoteButton({ sessionId, open, notePath = "/notebook/note" }: { sessionId: string; open: (sessionId: unknown) => Promise<CreatedResult>; notePath?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await open(sessionId);
            if (res.ok) router.push(`${notePath}/${res.id}` as Route);
            else setMessage(res.message);
          })
        }
      >
        {pending ? "Opening…" : "Session note"}
      </Button>
      {message ? (
        <span className="type-label text-ochre" role="status">
          {message}
        </span>
      ) : null}
    </span>
  );
}
