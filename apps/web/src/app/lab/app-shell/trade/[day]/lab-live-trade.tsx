"use client";

import { LiveTradePage } from "@/components/trade/live-trade-page";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LAB_TRADE_LINKS } from "@/lab/app-shell-trade";
import type { LiveTrade } from "@/lib/trades/trade-page";

/** The lab pretends to save: the rev goes up and the page keeps the value. Prev / next stay in the lab. */
export function LabLiveTrade({ trade, defaultTab }: { trade: LiveTrade; defaultTab?: "stats" | "strategy" }) {
  return <LiveTradePage trade={trade} saveExcursion={async (_id, rev) => ({ ok: true, rev: rev + 1 })} viewMode={<ViewModeSwitch currency="USD" />} links={LAB_TRADE_LINKS} defaultTab={defaultTab} />;
}
