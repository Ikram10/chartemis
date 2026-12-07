"use client";

import { EntryRow } from "@/components/backtest/entry-row";
import { WORKBENCH_BALANCE, WORKBENCH_INSTRUMENT, WORKBENCH_ROW, WORKBENCH_SESSION_SIZING, WORKBENCH_SETTINGS } from "@/lab/backtest-data";

/** The 6A lab's sample row (nothing is saved), sized on a flat $100,000. */
export function SampleRow({ rangeLabel, partials = false }: { rangeLabel: string; partials?: boolean }) {
  // V1.2 P1: half closed at 1.08760 at 09:10, the rest at the target (T).
  const start = partials ? { ...WORKBENCH_ROW, partials: [{ pct: 50, price: 1.0876, time: "2026-03-23T09:10" }], exitReason: "target" as const } : WORKBENCH_ROW;
  return (
    <EntryRow
      startDate={WORKBENCH_ROW.openTime.slice(0, 10)}
      start={start}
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
