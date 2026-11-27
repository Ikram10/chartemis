"use client";

import type { Route } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { RunningPnlChart } from "@/components/charts/running-pnl-chart";
import { DailyRBars } from "@/components/charts/series-charts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatR, roundTo } from "@/lib/format";
import type { LiveDay, LiveWeek, PeriodFigures } from "@/lib/trades/periods";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, MONEY_HIDDEN, unitFor, useLots, useViewMode, type Unit, type ViewMode } from "@/lib/view-mode";
import { LiveTradeTable } from "./live-trade-table";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
const signTone = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "text-muted-foreground");

/** Money in a currency, the shape `unitFor` gives for $. */
const moneyUnit = (symbol: string): Unit => ({ ...unitFor("currency"), name: symbol, netName: `net ${symbol}`, full: (v) => formatMoney(v, symbol), tick: (v) => formatMoney(v, symbol, { digits: 0 }) });

/**
 * A period's net in the view mode. R adds up trades with an R; money and % need one currency (Q93);
 * pips are gross. Coloured by the period's result on net R; with no R, money stays neutral (Q78).
 */
export function netOf(f: PeriodFigures, mode: ViewMode): { text: string; tone: string; why?: string } {
  const tone = f.result ? TONE[f.result] : "";
  const symbol = f.currency ? CURRENCY_SYMBOL[f.currency] : null;
  switch (mode) {
    case "currency":
      return f.netMoney === null || !symbol ? { text: "—", tone: "text-muted-foreground", why: "accounts in different currencies" } : { text: formatMoney(f.netMoney, symbol), tone };
    case "percent":
      return f.netPct === null ? { text: "—", tone: "text-muted-foreground", why: "accounts in different currencies" } : { text: unitFor("percent").full(f.netPct), tone };
    case "pips":
      return { text: unitFor("pips").full(f.grossPips), tone: signTone(roundTo(f.grossPips, 1)) };
    default:
      return f.netR === null ? { text: "—", tone: "text-muted-foreground", why: "no trades with R" } : { text: formatR(f.netR), tone };
  }
}

function Net({ f, className }: { f: PeriodFigures; className?: string }) {
  const mode = useViewMode((s) => s.mode);
  const n = netOf(f, mode);
  return (
    <span className={cn("tabular-nums", n.tone, className)}>
      {n.text}
      {n.why ? <span className="sr-only"> ({n.why})</span> : null}
    </span>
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

/**
 * A day's or week's stats grid (the lab's `StatsGrid`, on real trades): gross is before costs, so it
 * is money in R mode, never R; rates say how many trades they used; money is masked in privacy.
 */
export function PeriodStatsGrid({ f }: { f: PeriodFigures }) {
  const mode = useViewMode((s) => s.mode);
  const lots = useLots();
  const symbol = f.currency ? CURRENCY_SYMBOL[f.currency] : null;
  const money = (v: number | null) => (v === null || !symbol ? "—" : mode === "privacy" ? MASK : formatMoney(v, symbol, { signed: false }));
  const ofR = f.withR < f.trades ? ` with R` : "";
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
      <Stat label="Total trades">{f.trades}</Stat>
      {mode === "pips" ? (
        <Stat label="Gross pips">
          <span className={signTone(roundTo(f.grossPips, 1))}>{unitFor("pips").full(f.grossPips)}</span>
        </Stat>
      ) : (
        <Stat label="Gross P&L">
          {f.grossMoney === null || !symbol ? "—" : mode === "privacy" ? MASK : <span className={signTone(f.grossMoney)}>{formatMoney(f.grossMoney, symbol)}</span>}
        </Stat>
      )}
      <Stat label="Winners / losers" note={f.breakevens ? `${f.breakevens} BE` : undefined}>
        {f.wins} / {f.losses}
      </Stat>
      <Stat label="Commissions">{money(f.commission)}</Stat>
      <Stat label="Win rate" note={f.winRatePct === null ? undefined : `of ${f.withR}${ofR}`}>
        {f.winRatePct === null ? <span className="text-muted-foreground">—</span> : `${Math.round(f.winRatePct)}%`}
      </Stat>
      <Stat label="Volume">
        <span className="font-mono text-[13px]">{mode === "privacy" ? MASK : lots(f.volume)}</span>
        <span className="type-label ml-1 font-normal text-muted-foreground">lots</span>
      </Stat>
      <Stat label="Profit factor" note={f.profitFactor === null ? undefined : `of ${f.wins + f.losses} W / L`}>
        {f.profitFactor === null ? (
          <span className="text-muted-foreground">
            —<span className="sr-only">: no losing trade</span>
          </span>
        ) : (
          roundTo(f.profitFactor, 2).toFixed(2)
        )}
      </Stat>
      <Stat label="Swap">{money(f.swap)}</Stat>
    </dl>
  );
}

function Disclosure({ open, onToggle, controls, children }: { open: boolean; onToggle: () => void; controls: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="inline-flex items-center gap-2 rounded-sm text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronRight aria-hidden strokeWidth={1.5} className={cn("size-4 transition-transform duration-(--duration-ui)", open && "rotate-90")} />
      {children}
    </button>
  );
}

interface TableProps {
  readonly timeZone: string;
  readonly currencyOf: Readonly<Record<string, string>>;
}

/** A day card (design-direction §2.3) on real trades: date and net over the day's running result and stats; expanded, its trades. */
export function LiveDayCard({ day, defaultOpen = false, table }: { day: LiveDay; defaultOpen?: boolean; table: TableProps }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const mode = useViewMode((s) => s.mode);
  const symbol = day.figures.currency ? CURRENCY_SYMBOL[day.figures.currency] : "";
  // The curve follows the mode; R needs trades with R, so without them it is shown in money.
  const inR = (mode === "r" || mode === "privacy") && day.figures.withR > 0;
  const unit = mode === "pips" ? unitFor("pips") : inR ? unitFor("r") : mode === "privacy" ? MONEY_HIDDEN : mode === "percent" ? unitFor("percent") : moneyUnit(symbol);
  const curve = day.curve.map((p) => ({
    time: p.time,
    label: p.label,
    value: mode === "pips" ? p.pips : inR ? (p.r ?? 0) : mode === "percent" && day.figures.netPct !== null && day.figures.netMoney ? (p.money / day.figures.netMoney) * day.figures.netPct : p.money,
  }));
  return (
    <article id={`day-${day.key}`} aria-labelledby={`${id}-title`} className="card-surface flex scroll-mt-4 flex-col gap-4 p-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id={`${id}-title`} className="contents">
          <Disclosure open={open} onToggle={() => setOpen((o) => !o)} controls={`${id}-trades`}>
            {day.dateLabel}
          </Disclosure>
        </h2>
        <p className="type-label text-muted-foreground">
          Net <Net f={day.figures} className="text-base font-semibold" />
        </p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] lg:items-center">
        <figure className="flex flex-col gap-1">
          {curve.length > 1 ? <RunningPnlChart points={curve} unit={unit} className="h-[140px]" /> : <div className="type-label flex h-[140px] items-center text-muted-foreground">No closed trades</div>}
          <figcaption className="type-micro text-muted-foreground">The day&apos;s result at each close</figcaption>
        </figure>
        <PeriodStatsGrid f={day.figures} />
      </div>
      <div id={`${id}-trades`} hidden={!open}>
        <LiveTradeTable rows={day.rows} timeZone={table.timeZone} currencyOf={table.currencyOf} />
      </div>
    </article>
  );
}

const TILE = {
  win: "bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)]",
  loss: "bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)]",
  breakeven: "bg-raised outline-1 -outline-offset-1 outline-dashed outline-muted-foreground",
} as const;

/**
 * A week card (design-direction §2.3) on real trades: Monday-to-Friday tiles (a weekend day only
 * when it has trades), daily bars and the week's stats; expanded, its trades. The week's Discipline
 * score joins once trades are graded (4C).
 */
export function LiveWeekCard({ week, defaultOpen = false, today, table }: { week: LiveWeek; defaultOpen?: boolean; today: string; table: TableProps }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const mode = useViewMode((s) => s.mode);
  const symbol = week.figures.currency ? CURRENCY_SYMBOL[week.figures.currency] : "";
  const inR = mode === "r" || mode === "privacy";
  const barUnit = mode === "pips" ? unitFor("pips") : inR ? unitFor("r") : mode === "percent" ? unitFor("percent") : moneyUnit(symbol);
  const bars = week.days.map((d) => ({
    day: d.short,
    r: d.figures?.netR ?? 0,
    trades: d.trades,
    value: !d.figures ? 0 : mode === "pips" ? d.figures.grossPips : inR ? (d.figures.netR ?? 0) : mode === "percent" ? (d.figures.netPct ?? 0) : (d.figures.netMoney ?? 0),
  }));
  return (
    <article aria-labelledby={`${id}-title`} className="card-surface flex flex-col gap-5 p-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id={`${id}-title`} className="contents">
          <Disclosure open={open} onToggle={() => setOpen((o) => !o)} controls={`${id}-trades`}>
            {week.label}
          </Disclosure>
        </h2>
        <p className="type-label text-muted-foreground">
          Net <Net f={week.figures} className="text-base font-semibold" />
        </p>
      </header>
      <ol className={cn("grid gap-2", week.days.length > 5 ? "grid-cols-3 sm:grid-cols-6 lg:grid-cols-7" : "grid-cols-5")} aria-label={`${week.label}, by day`}>
        {week.days.map((d) => {
          const n = d.figures ? netOf(d.figures, mode) : null;
          return (
            <li key={d.key} className={cn("flex min-h-20 flex-col items-end justify-between rounded-md p-2.5 text-right", d.figures?.result ? TILE[d.figures.result] : "ring-1 ring-inset ring-border")}>
              <span className="type-label text-muted-foreground">{d.label}</span>
              {n ? (
                <>
                  <span className={cn("text-sm font-semibold tabular-nums", n.tone)}>{n.text}</span>
                  <span className="type-micro text-muted-foreground">{plural(d.trades, "trade")}</span>
                </>
              ) : d.key > today ? null : (
                <span className="type-micro text-muted-foreground">No trades</span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="grid gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
        <DailyRBars data={bars} unit={mode === "privacy" && !inR ? MONEY_HIDDEN : barUnit} className="h-[184px]" allTicks />
        <PeriodStatsGrid f={week.figures} />
      </div>
      <div id={`${id}-trades`} hidden={!open}>
        <LiveTradeTable rows={week.rows} timeZone={table.timeZone} currencyOf={table.currencyOf} />
      </div>
    </article>
  );
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
/** Not by colour alone: a win is underlined solid, a loss dashed, a breakeven dotted. */
const UNDERLINE = { win: "decoration-solid", loss: "decoration-dashed", breakeven: "decoration-dotted" } as const;

/**
 * The month of the newest trading day, Monday first. Traded days are underlined by result and jump
 * to their day card. Paging between months comes with the date range (Phase 5).
 */
export function LiveMiniCalendar({ days, dayHref }: { days: readonly LiveDay[]; dayHref: string }) {
  const mode = useViewMode((s) => s.mode);
  if (!days.length) return null;
  const month = days[0]!.key.slice(0, 7);
  const [y, m] = month.split("-").map(Number) as [number, number];
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const traded = new Map(days.filter((d) => d.key.startsWith(month)).map((d) => [Number(d.key.slice(8)), d]));
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const title = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  return (
    <section aria-labelledby="mini-calendar" className="card-surface flex flex-col gap-3 p-4">
      <h2 id="mini-calendar" className="type-card-title text-center">
        {title}
      </h2>
      <table className="w-full table-fixed text-center">
        <caption className="sr-only">{title}, traded days link to their trades</caption>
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
                const result = day?.figures.result ?? null;
                return (
                  <td key={dom} className="py-0.5">
                    {day ? (
                      <Tooltip>
                        <TooltipTrigger
                          render={<Link href={`${dayHref}#day-${day.key}` as Route} />}
                          aria-label={`${day.dateLabel}: ${result ?? "no R"}, ${plural(day.figures.trades, "trade")}`}
                          className={cn(
                            "type-label inline-flex size-7 items-center justify-center rounded-sm font-semibold tabular-nums underline decoration-2 underline-offset-4 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring",
                            result ? [UNDERLINE[result], TONE[result]] : "decoration-dotted",
                          )}
                        >
                          {dom}
                        </TooltipTrigger>
                        <TooltipContent>
                          <span className="tabular-nums">
                            {netOf(day.figures, mode).text} · {plural(day.figures.trades, "trade")}
                          </span>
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

/** The one hero of the Day and Week views: net over the trades shown (all time, newest 500). */
export function AllTimeHero({ f, capped }: { f: PeriodFigures; capped: boolean }) {
  const mode = useViewMode((s) => s.mode);
  const n = netOf(f, mode);
  return (
    <section aria-labelledby="period-net" className="card-surface flex flex-col gap-1 p-5">
      <h2 id="period-net" className="type-label text-muted-foreground">
        {mode === "pips" ? "Gross pips" : "Net result"} · {capped ? "newest 500 trades" : "all time"}
      </h2>
      <p className={cn("type-kpi-hero tabular-nums", n.tone)}>
        {n.text}
        {n.why ? <span className="sr-only"> ({n.why})</span> : null}
      </p>
      <p className="type-label text-muted-foreground tabular-nums">
        {plural(f.trades, "trade")} · {f.wins} W · {f.breakevens} BE · {f.losses} L{f.withR < f.trades ? ` · ${f.withR} with R` : ""}
      </p>
    </section>
  );
}

export type LiveTradesView = "day" | "week" | "table";

/** Day · Week · Table on the real Trades pages: each view is its own page, so these are links. */
export function LiveViewTabs({ view, hrefs }: { view: LiveTradesView; hrefs: Readonly<Record<LiveTradesView, string>> }) {
  const views: readonly { id: LiveTradesView; label: string }[] = [
    { id: "day", label: "Day" },
    { id: "week", label: "Week" },
    { id: "table", label: "Table" },
  ];
  return (
    <nav aria-label="Trades view" className="inline-flex h-8 items-center gap-0.5 self-start rounded-md bg-raised p-0.5">
      {views.map((v) => (
        <Link
          key={v.id}
          href={hrefs[v.id] as Route}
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

/** The Day or Week view's body: the cards, with the hero and calendar beside them. */
export function LivePeriodsView({
  view,
  days,
  weeks,
  total,
  capped,
  today,
  table,
  dayHref,
}: {
  view: "day" | "week";
  days: readonly LiveDay[];
  weeks: readonly LiveWeek[];
  total: PeriodFigures;
  capped: boolean;
  today: string;
  table: TableProps;
  dayHref: string;
}) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex flex-col gap-4">
        {view === "day"
          ? days.map((d, i) => <LiveDayCard key={d.key} day={d} defaultOpen={i === 0} table={table} />)
          : weeks.map((w, i) => <LiveWeekCard key={w.key} week={w} defaultOpen={i === 0} today={today} table={table} />)}
      </div>
      <aside className="flex flex-col gap-4 xl:sticky xl:top-4">
        <AllTimeHero f={total} capped={capped} />
        <LiveMiniCalendar days={days} dayHref={dayHref} />
      </aside>
    </div>
  );
}
