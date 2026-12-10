"use client";

import type { ReactNode } from "react";
import { formatR } from "@/lib/format";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatMoney, useViewMode } from "@/lib/view-mode";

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
export function TradesTableBar({
  rows,
  countLabel,
  action,
  currencyOf,
}: {
  rows: readonly TradeListRow[];
  countLabel?: string;
  action?: ReactNode;
  /** Each account's currency: in the money view the bar shows money when the listed trades share one (Q93), else R. */
  currencyOf?: Readonly<Record<string, string>>;
}) {
  const mode = useViewMode((s) => s.mode);
  const f = tableBarFigures(rows);
  const live = rows.filter((t) => t.tradeType === "live");
  const currencies = new Set(live.map((t) => currencyOf?.[t.accountId] ?? "USD"));
  const netMoney = live.reduce((s, t) => s + (t.net ?? 0), 0);
  const symbol = CURRENCY_SYMBOL[[...currencies][0] as keyof typeof CURRENCY_SYMBOL] ?? "";
  // The $ view shows money when the listed trades share a currency; every other view (and privacy,
  // where R stays visible, Q49) shows net R, as the table's Net R column does.
  const showMoney = mode === "currency" && currencyOf !== undefined && currencies.size === 1 && live.length > 0;
  const net = showMoney ? formatMoney(netMoney, symbol) : f.netR === null ? "—" : formatR(f.netR);
  const value = showMoney ? netMoney : f.netR;
  const tone = value === null || net === formatR(0) || net === formatMoney(0, symbol) ? undefined : value > 0 ? "text-laurel" : "text-terracotta";
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1" data-trades-bar>
      <dl className="type-label flex flex-wrap items-baseline gap-x-6 gap-y-1 tabular-nums">
        <div className="flex items-baseline gap-1.5">
          <dt className="text-muted-foreground">Net</dt>
          <dd className={cn("type-figure font-semibold", tone)}>
            {net}
            {!showMoney && f.withR < f.trades ? <span className="type-label ml-1 font-normal text-muted-foreground">of {f.withR} with R</span> : null}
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
