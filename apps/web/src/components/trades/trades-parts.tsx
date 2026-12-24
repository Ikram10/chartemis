"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { usePageCurrency } from "@/components/currency-context";
import { resultOf } from "@/components/result-badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { roundTo } from "@/lib/format";
import { formatUsd, MASK, unitFor, useLots, useViewMode, MONEY_HIDDEN, type ViewMode } from "@/lib/view-mode";
import { inMode, type PeriodStats, type TradingDay } from "@/lab/trades-data";

export type TradesView = "day" | "week" | "table";

const VIEWS: readonly { id: TradesView; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "table", label: "Table" },
];

/** Day · Week · Table (design-direction §2.3). Each view is its own page, so these are links. */
export function ViewTabs({ view }: { view: TradesView }) {
  return (
    <nav aria-label="Trades view" className="inline-flex h-8 items-center gap-0.5 self-start rounded-md bg-raised p-0.5">
      {VIEWS.map((v) => (
        <Link
          key={v.id}
          href={`/lab/trades/${v.id}`}
          aria-current={v.id === view ? "page" : undefined}
          className={cn(
            "inline-flex h-7 items-center rounded-sm px-3 text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
            v.id === view ? "segment-active" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
export const toneOf = (r: number) => TONE[resultOf(r)];
/** By sign only: the ±0.1R breakeven band applies to net R, not to gross figures. */
const signTone = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "text-muted-foreground");
/** Two decimals by the one display rounding rule (half away from zero). */
export const formatRatio = (v: number) => roundTo(v, 2).toFixed(2);

/** Effective view mode for lab Trades screens: falls back to R when money view is off (mixed or non-USD fixture account). */
export function useLabTradesMode() {
  const currency = usePageCurrency();
  const moneyOff = currency === "mixed" || currency === null;
  const raw = useViewMode((s) => s.mode);
  const mode: ViewMode = (raw === "currency" || raw === "percent") && moneyOff ? "r" : raw;
  return { mode, moneyOff, currency, unit: unitFor(mode, { currency }) };
}

/** The period's net in the view mode, coloured by net R (a sign is always shown). */
export function NetFigure({ stats, className }: { stats: Pick<PeriodStats, "net">; className?: string }) {
  const { mode, unit } = useLabTradesMode();
  return (
    <span className={cn("tabular-nums", unit.masked ? undefined : toneOf(stats.net.r), className)}>{unit.full(inMode(stats.net, mode))}</span>
  );
}

function Stat({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold whitespace-nowrap tabular-nums">
        {children}
        {note ? <span className="type-label ml-1.5 font-normal text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The stats grid of a day or week card (TradeZella's Total trades, Gross P&L, Winners / Losers,
 * Commissions, Win rate, Volume, Profit factor). Gross follows the view mode except R ($ there); the profit factor
 * stays in R. Periods this small always sit under ~10 trades, so rates carry their count.
 */
export function StatsGrid({ stats }: { stats: PeriodStats }) {
  const { mode, moneyOff, currency } = useLabTradesMode();
  const lots = useLots();
  // Gross is before costs, so it is never shown as R (R is net, CLAUDE.md #2): $ in R mode.
  // Gross is before costs, so never R; in privacy it is money, so hidden.
  const grossMode = mode === "r" || mode === "privacy" ? "currency" : mode;
  const gross = inMode(stats.gross, grossMode);
  const grossUnit = mode === "privacy" ? MONEY_HIDDEN : unitFor(grossMode, { currency });
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
      <Stat label="Total trades">{stats.trades}</Stat>
      <Stat label={mode === "pips" ? "Gross pips" : "Gross P&L"}>
        {moneyOff && grossMode !== "pips" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className={grossUnit.masked ? undefined : signTone(gross)}>{grossUnit.full(gross)}</span>
        )}
      </Stat>
      <Stat label="Winners / losers" note={stats.breakevens ? `${stats.breakevens} BE` : undefined}>
        {stats.wins} / {stats.losses}
      </Stat>
      <Stat label={mode === "currency" || mode === "privacy" || moneyOff ? "Commissions" : "Commissions ($)"}>
        {mode === "privacy" ? MASK : moneyOff ? <span className="text-muted-foreground">—</span> : formatUsd(stats.commission, { signed: false })}
      </Stat>
      <Stat label="Win rate" note={`of ${stats.trades}`}>
        {Math.round(stats.winRatePct)}%
      </Stat>
      <Stat label="Volume">
        <span className="font-mono text-[13px]">{lots(stats.volume)}</span>
        <span className="type-label ml-1 font-normal text-muted-foreground">lots</span>
      </Stat>
      <Stat label="Profit factor" note={stats.profitFactor === null ? undefined : `of ${stats.wins + stats.losses} W / L`}>
        {stats.profitFactor === null ? (
          <span className="text-muted-foreground">
            —<span className="sr-only">: no losing trade</span>
          </span>
        ) : (
          formatRatio(stats.profitFactor)
        )}
      </Stat>
    </dl>
  );
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
/** Not by colour alone: a win is underlined solid, a loss dashed, a breakeven dotted. */
const UNDERLINE = { win: "decoration-solid", loss: "decoration-dashed", breakeven: "decoration-dotted" } as const;
const RESULT_WORD = { win: "win", loss: "loss", breakeven: "breakeven" } as const;

function CalendarTip({ day }: { day: TradingDay }) {
  const { mode, unit } = useLabTradesMode();
  return (
    <span className="tabular-nums">
      {unit.full(inMode(day.stats.net, mode))} · {plural(day.stats.trades, "trade")}
    </span>
  );
}

/**
 * Small month calendar beside the Day and Week views (TradeZella's, Monday-first). Traded days
 * are underlined in the result colour and jump to their day card; month arrows wait for real data.
 */
/** Traded days link to their card in the Day view. */
export function MiniCalendar({ days }: { days: readonly TradingDay[] }) {
  const traded = new Map(days.map((d) => [d.dayOfMonth, d]));
  const lead = (new Date(Date.UTC(2026, 10, 1)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: 30 }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <section aria-labelledby="mini-calendar" className="card-surface flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon-sm" aria-label="Previous month">
          <ChevronLeft aria-hidden strokeWidth={1.5} />
        </Button>
        <h2 id="mini-calendar" className="type-card-title">
          November 2026
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label="Next month">
          <ChevronRight aria-hidden strokeWidth={1.5} />
        </Button>
      </div>
      <table className="w-full table-fixed text-center">
        <caption className="sr-only">November 2026, traded days link to their trades</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="type-micro pb-1 font-medium text-muted-foreground">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map((dom, j) => {
                if (dom === null) return <td key={`b${j}`} />;
                const day = traded.get(dom);
                const result = day ? resultOf(day.stats.net.r) : null;
                return (
                  <td key={dom} className="py-0.5">
                    {day && result ? (
                      <Tooltip>
                      <TooltipTrigger
                        render={<Link href={`/lab/trades/day#day-${day.dayOfMonth}`} />}
                        aria-label={`${day.dateLabel}: ${RESULT_WORD[result]}, ${plural(day.stats.trades, "trade")}`}
                        className={cn(
                          "type-label inline-flex size-7 items-center justify-center rounded-sm font-semibold tabular-nums underline decoration-2 underline-offset-4 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring",
                          UNDERLINE[result],
                          toneOf(day.stats.net.r),
                        )}
                      >
                        {dom}
                      </TooltipTrigger>
                      <TooltipContent>
                        <CalendarTip day={day} />
                      </TooltipContent>
                      </Tooltip>
                    ) : (
                      <span className="type-label inline-flex size-7 items-center justify-center text-muted-foreground tabular-nums">{dom}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * The month's net as the Day and Week views' one hero (design-direction §1, §8), in the right
 * column above the calendar, so the TradeZella card list keeps its layout.
 */
export function MonthHero({ stats }: { stats: PeriodStats }) {
  const { mode, unit } = useLabTradesMode();
  return (
    <section aria-labelledby="month-net" className="card-surface flex flex-col gap-1 p-5">
      <h2 id="month-net" className="type-label text-muted-foreground">
        {mode === "pips" ? "Gross pips" : "Net result"} · Nov 2026
      </h2>
      <p className={cn("type-kpi-hero tabular-nums", unit.masked ? undefined : toneOf(stats.net.r))}>{unit.full(inMode(stats.net, mode))}</p>
      <p className="type-label text-muted-foreground tabular-nums">
        {plural(stats.trades, "trade")} · {stats.wins} W · {stats.breakevens} BE · {stats.losses} L
      </p>
    </section>
  );
}
