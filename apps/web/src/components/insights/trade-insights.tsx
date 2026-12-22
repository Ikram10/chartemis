"use client";

import type { Insight } from "@chartemis/core";
import { useState } from "react";
import { InsightsPopover } from "./insight-list";

/**
 * The live trade header's Insights button (5E-ii; readiness plan 3.4). They are worked out when it is
 * first opened, since they read your whole history: the count joins the button then.
 */
export function TradeInsights({ load }: { load: () => Promise<Insight[] | null> }) {
  const [state, setState] = useState<{ readonly insights: readonly Insight[] | null } | "loading" | null>(null);
  const open = async () => {
    // A failed answer is asked for again the next time it opens.
    if (state === "loading" || (state && state.insights)) return;
    setState("loading");
    setState({ insights: await load().catch(() => null) });
  };
  const note = state === null || state === "loading" ? "Working them out…" : "No insights: they cover closed trades on the accounts selected in the header, or they couldn't be worked out just now.";
  return <InsightsPopover insights={state && state !== "loading" ? state.insights : null} pending={note} onOpen={open} />;
}
