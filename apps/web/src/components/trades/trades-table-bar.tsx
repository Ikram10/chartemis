"use client";

import type { ReactNode } from "react";
import { formatR } from "@/lib/format";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";

/** The figures the bar shows, from the rows the table lists (live trades only; missed and sample trades never count). */
export function tableBarFigures(rows: readonly TradeListRow[]) {
  const live = rows.filter((t) => t.tradeType === "live");
  const withR = live.filter((t) => t.r !== null);
  const netR = withR.reduce((s, t) => s + (t.r ?? 0), 0);
  return {
    trades: live.length,
    withR: withR.length,
    netR: withR.length ? netR : null,
    wins: live.filter((t) => t.result === "win").length,
    breakevens: live.filter((t) => t.result === "breakeven").length,
    losses: live.filter((t) => t.result === "loss").length,
    graded: live.filter((t) => t.graded || t.rating).length,
  };
}

/**
 * The Trades table's own line (UI upgrade PR 3, Ikram 10 Dec 2026): what the list adds up to, in
 * place of a bare count over a blank band. Net R by its sign as shown (Q76), W/BE/L, and how many are
 * graded (the trades that still need you); Export sits at its end.
 */
export function TradesTableBar({ rows, countLabel, action }: { rows: readonly TradeListRow[]; countLabel?: string; action?: ReactNode }) {
  const f = tableBarFigures(rows);
  const net = f.netR === null ? "—" : formatR(f.netR);
  const tone = f.netR === null || net === formatR(0) ? undefined : f.netR > 0 ? "text-laurel" : "text-terracotta";
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1" data-trades-bar>
      <dl className="type-label flex flex-wrap items-baseline gap-x-6 gap-y-1 tabular-nums">
        <div className="flex items-baseline gap-1.5">
          <dt className="text-muted-foreground">Net</dt>
          <dd className={cn("type-figure font-semibold", tone)}>
            {net}
            {f.withR < f.trades ? <span className="type-label ml-1 font-normal text-muted-foreground">of {f.withR} with R</span> : null}
          </dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt className="sr-only">Results</dt>
          <dd>
            {f.wins} W · {f.breakevens} BE · {f.losses} L
          </dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt className="sr-only">Graded</dt>
          <dd className="text-muted-foreground">
            <span className="text-foreground">{f.graded}</span> of {f.trades} graded
          </dd>
        </div>
        {countLabel ? (
          <div className="flex items-baseline gap-1.5">
            <dt className="sr-only">Trades listed</dt>
            <dd className="text-muted-foreground">{countLabel}</dd>
          </div>
        ) : null}
      </dl>
      {action ? <div className="ml-auto">{action}</div> : null}
    </div>
  );
}
