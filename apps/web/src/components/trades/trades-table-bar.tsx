"use client";

import type { ReactNode } from "react";
import { usePageSteps } from "@/components/steps-context";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatR, roundTo } from "@/lib/format";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";
import { formatMoney, grossStepsLabel, stepsUnit, unitFor, useShownMode } from "@/lib/view-mode";

/** The figures the bar shows, from the rows the table lists (live trades only; missed and sample trades never count). */
export function tableBarFigures(rows: readonly TradeListRow[]) {
  const live = rows.filter((t) => t.tradeType === "live");
  const withR = live.filter((t) => t.r !== null);
  const netR = withR.reduce((s, t) => s + (t.r ?? 0), 0);
  const withPips = live.filter((t) => t.pips !== null);
  const grossPips = withPips.reduce((s, t) => s + (t.pips ?? 0), 0);
  return {
    trades: live.length,
    withR: withR.length,
    netR: withR.length ? netR : null,
    withPips: withPips.length,
    grossPips: withPips.length ? grossPips : null,
    wins: live.filter((t) => t.result === "win").length,
    breakevens: live.filter((t) => t.result === "breakeven").length,
    losses: live.filter((t) => t.result === "loss").length,
    graded: live.filter((t) => t.graded || t.rating).length,
  };
}

/**
 * The Trades table's own line (UI upgrade PR 3, Ikram 10 Dec 2026; P1-5 unit modes): what the list
 * adds up to, in place of a bare count over a blank band. Net in the active unit (R, $, %, or gross
 * pips/ticks when unmixed; privacy keeps R visible per Q49), W/BE/L, and how many are graded.
 */
export function TradesTableBar({
  rows,
  countLabel,
  action,
  currencyOf,
  startBalanceOf,
  premium = false,
}: {
  rows: readonly TradeListRow[];
  countLabel?: string;
  action?: ReactNode;
  /** Each account's currency: in the money view the bar shows money when the listed trades share one (Q93), else R. */
  currencyOf?: Readonly<Record<string, string>>;
  /** Each account's starting balance: in % mode shows net % when accounts share one currency. */
  startBalanceOf?: Readonly<Record<string, number>>;
  /** Opt-in S2C premium Trades Table compact summary bar styling (lab preview only). */
  premium?: boolean;
}) {
  const mode = useShownMode(false);
  const pageSteps = usePageSteps();
  const f = tableBarFigures(rows);
  const live = rows.filter((t) => t.tradeType === "live");
  const currencies = new Set(live.map((t) => currencyOf?.[t.accountId] ?? "USD"));
  const netMoney = live.reduce((s, t) => s + (t.net ?? 0), 0);
  const symbol = CURRENCY_SYMBOL[[...currencies][0] as keyof typeof CURRENCY_SYMBOL] ?? "";

  const accountIds = [...new Set(live.map((t) => t.accountId))];
  const totalBase =
    startBalanceOf && currencies.size === 1 && accountIds.length > 0
      ? accountIds.reduce((sum, id) => sum + (startBalanceOf[id] ?? 0), 0)
      : 0;

  const showMoney = mode === "currency" && currencyOf !== undefined && currencies.size === 1 && live.length > 0;
  const showPercent = mode === "percent" && totalBase > 0 && live.length > 0;
  const showPips = mode === "pips" && pageSteps.step !== null && f.grossPips !== null;

  let label = "Net";
  let net: string;
  let value: number | null;
  let digits = 2;

  if (showMoney) {
    net = formatMoney(netMoney, symbol);
    value = netMoney;
  } else if (showPercent) {
    const pct = (netMoney / totalBase) * 100;
    net = unitFor("percent").full(pct);
    value = pct;
  } else if (showPips) {
    label = grossStepsLabel(pageSteps.step);
    net = stepsUnit(pageSteps.step!).full(f.grossPips!);
    value = f.grossPips;
    digits = 1;
  } else {
    net = f.netR === null ? "—" : formatR(f.netR);
    value = f.netR;
  }

  const rounded = value === null ? 0 : roundTo(value, digits);
  const tone = value === null || rounded === 0 ? undefined : rounded > 0 ? "text-laurel" : "text-terracotta";
  const inR = !showMoney && !showPercent && !showPips;

  return (
    <div
      data-trades-bar
      data-trades-table-summary={premium ? "s2c" : undefined}
      className={cn(
        "flex flex-wrap items-center",
        premium ? "card-surface justify-between gap-x-6 gap-y-3 px-4 py-3" : "gap-x-6 gap-y-1",
      )}
    >
      <dl
        className={cn(
          "type-label flex flex-wrap items-baseline tabular-nums",
          premium ? "gap-x-5 gap-y-1.5" : "gap-x-6 gap-y-1",
        )}
      >
        <div className="flex items-baseline gap-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className={cn("type-figure font-semibold", tone)}>
            {net}
            {inR && f.withR < f.trades ? <span className="type-label ml-1 font-normal text-muted-foreground">of {f.withR} with R</span> : null}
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
      {action ? <div className={cn(premium ? "flex max-w-full flex-wrap items-center gap-2 max-sm:w-full" : "ml-auto")}>{action}</div> : null}
    </div>
  );
}
