"use client";

import { LiveTradePage } from "@/components/trade/live-trade-page";
import type { LiveTrade } from "@/lib/trades/trade-page";

/** The lab pretends to save: the rev goes up and the page keeps the value. */
export function LabLiveTrade({ trade }: { trade: LiveTrade }) {
  return <LiveTradePage trade={trade} saveExcursion={async (_id, rev) => ({ ok: true, rev: rev + 1 })} />;
}
