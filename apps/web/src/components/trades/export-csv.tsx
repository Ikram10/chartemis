"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { csvFileName, tradesCsv } from "@/lib/trades/csv";
import type { TradeListRow } from "@/lib/trades/mapping";
import { useViewMode } from "@/lib/view-mode";

/**
 * Export CSV (V1.1 P1-12, F13): the trades the table shows, with their stored grades, built in this
 * browser. Privacy mode leaves money and size out of the file, as it hides them on screen.
 */
export function ExportCsvButton({
  rows,
  timeZone,
  currencyOf,
  className,
  waiting = false,
}: {
  rows: readonly TradeListRow[];
  timeZone: string;
  currencyOf: Readonly<Record<string, string>>;
  className?: string;
  /** The rows aren't final yet (a note search is running). */
  waiting?: boolean;
}) {
  const privacy = useViewMode((s) => s.mode) === "privacy";
  const download = () => {
    // A byte-order mark so spreadsheet apps read the file as UTF-8.
    const blob = new Blob([`﻿${tradesCsv(rows, { timeZone, currencyOf, privacy })}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFileName(new Date(), timeZone);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const n = rows.length;
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={download}
      disabled={waiting}
      className={className}
      title={privacy ? "Privacy is on: money and size are left out of the file" : undefined}
      aria-label={`Export CSV: ${n} ${n === 1 ? "trade" : "trades"}${privacy ? ", without money and size" : ""}`}
    >
      <Download aria-hidden strokeWidth={1.5} /> Export CSV
    </Button>
  );
}
