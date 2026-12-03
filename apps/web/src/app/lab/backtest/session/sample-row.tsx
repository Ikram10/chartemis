"use client";

import { EntryRow } from "@/components/backtest/entry-row";
import { WORKBENCH_BALANCE, WORKBENCH_INSTRUMENT, WORKBENCH_ROW, WORKBENCH_SESSION_SIZING, WORKBENCH_SETTINGS } from "@/lab/backtest-data";

/** The 6A lab's sample row (nothing is saved), sized on a flat $100,000. */
export function SampleRow({ rangeLabel }: { rangeLabel: string }) {
  return (
    <EntryRow
      startDate={WORKBENCH_ROW.openTime.slice(0, 10)}
      start={WORKBENCH_ROW}
      sizing={WORKBENCH_SESSION_SIZING}
      balanceAt={() => WORKBENCH_BALANCE}
      riskCapPct={1}
      instruments={[WORKBENCH_INSTRUMENT]}
      defaultSymbol={WORKBENCH_INSTRUMENT.symbol}
      settings={WORKBENCH_SETTINGS}
      accountCurrency="USD"
      moneySymbol="$"
      sessionRange={{ from: "2026-03-02", to: "2026-03-20", label: rangeLabel }}
    />
  );
}
