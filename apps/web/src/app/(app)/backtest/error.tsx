"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function BacktestError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="backtest" title="Backtesting didn't load" back={{ href: "/", label: "Back to the Dashboard" }} retry={() => retry()} />;
}
