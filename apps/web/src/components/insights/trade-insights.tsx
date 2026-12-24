"use client";

import type { Insight } from "@chartemis/core";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InsightsPopover } from "./insight-list";

/**
 * The live trade header's Insights button (5E-ii; readiness plan 3.4). They are worked out when it is
 * first opened, since they read your whole history: the count joins the button then.
 */
export function TradeInsights({ load }: { load: () => Promise<Insight[] | "not-covered" | null> }) {
  const [state, setState] = useState<{ readonly answer: readonly Insight[] | "not-covered" | null } | "loading" | null>(null);
  const open = async () => {
    // A failed answer is asked for again the next time it opens, or by Try again.
    if (state === "loading" || state?.answer) return;
    setState("loading");
    setState({ answer: await load().catch(() => null) });
  };
  const answer = state && state !== "loading" ? state.answer : null;
  const waiting = state === null || state === "loading";
  return (
    <InsightsPopover
      insights={answer === "not-covered" ? null : answer}
      onOpen={open}
      pending={waiting ? "Working them out…" : answer === "not-covered" ? "Insights cover closed trades on the accounts selected in the header." : "They couldn't be worked out just now."}
      action={
        !waiting && answer === null ? (
          <Button variant="outline" size="sm" className="self-start" onClick={open}>
            Try again
          </Button>
        ) : null
      }
    />
  );
}
