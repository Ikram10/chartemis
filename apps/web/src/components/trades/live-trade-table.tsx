"use client";

import type { Route } from "next";
import Link from "next/link";
import { NoStopFlag } from "@/components/flags";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatR, pairLabel, rangeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";
import { noStopReason, type TradeListRow } from "@/lib/trades/mapping";
import { RatingCell } from "./rating-cell";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";


/**
 * The Trades table on real trades (design-direction §2.3, Trade view; Phase 4B-i): newest first, net
 * in the account's currency (masked in privacy), R net of costs, and a No stop flag in place of R
 * when there is none, never 0R. Colours come from the stored result, decided on R with the account's
 * own breakeven; a trade with no R keeps a neutral net (Q78). Day and Week views come with 4B-iii.
 */
/** "EURUSD" → "EUR/USD" for six-letter currency pairs; anything else as stored. */
export { pairLabel } from "@/lib/format";

export function LiveTradeTable({
  rows,
  timeZone,
  currencyOf,
  opened = "date-time",
  bare = false,
}: {
  rows: readonly TradeListRow[];
  timeZone: string;
  currencyOf: Readonly<Record<string, string>>;
  /** Inside a day card the date is in the heading, so the time alone; in a week card, day and time. */
  opened?: "date-time" | "day-time" | "time";
  /** Inside a card: no surface of its own. */
  bare?: boolean;
}) {
  const mode = useViewMode((s) => s.mode);
  // In a day or week card on a phone: time, pair (its link names the side), rating and Net R, with no sideways scroll (V1.1 P0-8).
  const ph = bare ? "max-sm:hidden" : undefined;
  const when = new Intl.DateTimeFormat(
    "en-GB",
    opened === "time"
      ? { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
      : opened === "day-time"
        ? { timeZone, weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
        : { timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  );
  return (
    <div className={cn("overflow-x-auto", !bare && "card-surface p-2")}>
      <Table className="text-[13px]">
        <caption className="sr-only">Your trades, newest first. Times in {timeZone}.</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">Opened</TableHead>
            <TableHead className="type-micro text-muted-foreground">Pair</TableHead>
            <TableHead className={cn("type-micro text-muted-foreground", ph)}>Side</TableHead>
            <TableHead className={cn("type-micro text-muted-foreground", ph)}>Model</TableHead>
            <TableHead className={cn("type-micro text-muted-foreground", ph)}>Window</TableHead>
            <TableHead className="type-micro text-muted-foreground">Rules kept</TableHead>
            <TableHead className={cn("type-micro text-right text-muted-foreground", ph)}>Net</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Net R</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((t) => {
            const symbol = CURRENCY_SYMBOL[(currencyOf[t.accountId] ?? "USD") as keyof typeof CURRENCY_SYMBOL] ?? "";
            return (
              <TableRow key={t.id} className="h-10 has-[a:focus-visible]:bg-raised has-[a:focus-visible]:shadow-[inset_2px_0_0_var(--color-foreground)]">
                <TableCell className="tabular-nums">{when.format(new Date(t.openedAt))}</TableCell>
                <TableCell className="font-medium">
                  <Link
                    href={`/trades/${t.id}` as Route}
                    data-row-link
                    className="rounded-sm underline decoration-muted-foreground/50 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`${pairLabel(t.symbol)} ${t.direction === "long" ? "long" : "short"}, opened ${when.format(new Date(t.openedAt))}: open the trade`}
                  >
                    {pairLabel(t.symbol)}
                  </Link>
                </TableCell>
                <TableCell className={ph}>{t.direction === "long" ? "Long" : "Short"}</TableCell>
                <TableCell className={ph}>
                  {t.modelName ?? <span className="text-muted-foreground">No model</span>}
                  {t.discretionary ? <span className="type-label ml-1.5 text-muted-foreground">· Discretionary</span> : null}
                  {t.tradeType === "missed" ? <span className="type-label ml-1.5 text-muted-foreground">· Missed</span> : null}
                </TableCell>
                <TableCell className={cn("text-muted-foreground", ph)}>{t.window ? rangeLabel(t.window) : "—"}</TableCell>
                <TableCell>
                  <RatingCell t={t} />
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", ph, mode !== "privacy" && (t.result === "win" ? "text-laurel" : t.result === "loss" ? "text-terracotta" : ""))}>
                  {t.net === null ? "—" : mode === "privacy" ? MASK : formatMoney(t.net, symbol)}
                </TableCell>
                <TableCell className="text-right">
                  {t.r !== null ? (
                    <span className={cn("font-medium tabular-nums", t.result === "win" ? "text-laurel" : t.result === "loss" ? "text-terracotta" : "text-muted-foreground")}>{formatR(t.r)}</span>
                  ) : t.rStatus === "missed" ? (
                    <span className="text-muted-foreground">—</span>
                  ) : t.rStatus === "no-pip-value" ? (
                    <span className="type-label text-warn">Needs a pip value</span>
                  ) : (
                    <NoStopFlag reason={noStopReason(t.rStatus, t.stop, t.entry)} />
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/** No trades yet: one next step. */
export function NoTrades({ canAdd }: { canAdd: boolean }) {
  return (
    <div className="card-surface flex flex-col items-start gap-3 p-6">
      <h2 className="type-card-title">No trades yet</h2>
      <p className="type-body text-muted-foreground">
        {canAdd ? "Import a cTrader history export, or add your first trade by hand." : "Add an account and your instruments first, then add a trade."}
      </p>
      <Link href={(canAdd ? "/import" : "/settings/accounts") as Route} className={buttonVariants()}>
        {canAdd ? "Import trades" : "Add an account"}
      </Link>
    </div>
  );
}
