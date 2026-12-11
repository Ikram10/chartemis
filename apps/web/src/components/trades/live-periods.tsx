"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { createContext, Suspense, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { instrumentWords, type Insight, type Instrument } from "@chartemis/core";
import { RunningPnlChart } from "@/components/charts/running-pnl-chart";
import { DayInsightsButton } from "@/components/insights/insight-list";
import { DailyRBars } from "@/components/charts/series-charts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatR, pairLabel, rangeLabel, roundTo, sideLabel } from "@/lib/format";
import type { LiveDay, LiveWeek, PeriodFigures } from "@/lib/trades/periods";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";
import { listWords } from "@/lib/steps";
import { formatMoney, MASK, MONEY_HIDDEN, stepsUnit, unitFor, useShownMode, type Unit, type ViewMode } from "@/lib/view-mode";
import { LiveTradeTable } from "./live-trade-table";
import { RatingCell } from "./rating-cell";
import { ScoreBar } from "@/components/charts/score-radar";
import { disciplineOfRatings } from "@/lib/grading/view";

/** Whether the trades shown span currencies: then the money view shows R (Q93). */
const Mixed = createContext(false);
const useMode = () => useShownMode(useContext(Mixed));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
const signTone = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "text-muted-foreground");

/** Money in a currency, the shape `unitFor` gives for $. */
const moneyUnit = (symbol: string): Unit => ({ ...unitFor("currency"), name: symbol, netName: `net ${symbol}`, full: (v) => formatMoney(v, symbol), tick: (v) => formatMoney(v, symbol, { digits: 0 }) });

/** Coloured by sign as displayed (Q76): a value that rounds to zero has no colour. */
const shownTone = (v: number, digits: number) => {
  const shown = roundTo(v, digits);
  return shown > 0 ? "text-laurel" : shown < 0 ? "text-terracotta" : "";
};

/**
 * A period's net in the view mode. R adds up trades with an R; money and % need one currency (Q93);
 * pips are gross.
 * - A day (`byResult`) is coloured by its result on summed net R, within the account's band (Q46).
 *   Money and % take that colour only when every trade has R; otherwise their own sign (Q78).
 * - A week or longer is coloured by sign as displayed (Q76: the band is for trades and days).
 */
/** One wording for a period whose trades use different units or steps (V1.2 P0-2). */
const MIXED_STEPS = (f: PeriodFigures) => `not added: its trades use ${listWords(f.mixedSteps.map((x) => `${x}s`)) || "different steps"}`;
const MIXED_UNITS = (f: PeriodFigures) => `not added: its trades use ${listWords(f.mixedUnits.map((x) => `${x}s`)) || "different units"}`;
/** A period's step word, plural ("pips", "ticks"); pips when unset. */
const stepsOf = (f: PeriodFigures) => instrumentWords({ stepName: (f.stepName ?? undefined) as Instrument["stepName"] }).steps;

export function netOf(f: PeriodFigures, mode: ViewMode, byResult = false): { text: string; tone: string; why?: string } {
  const resultTone = byResult && f.result ? TONE[f.result] : null;
  const allR = f.withR === f.trades;
  const symbol = f.currency ? CURRENCY_SYMBOL[f.currency] : null;
  switch (mode) {
    case "currency":
      return f.netMoney === null || !symbol
        ? { text: "—", tone: "text-muted-foreground", why: "accounts in different currencies" }
        : { text: formatMoney(f.netMoney, symbol), tone: (allR && resultTone) || shownTone(f.netMoney, 2) };
    case "percent":
      return f.netPct === null
        ? { text: "—", tone: "text-muted-foreground", why: "accounts in different currencies" }
        : { text: unitFor("percent").full(f.netPct), tone: (allR && resultTone) || shownTone(f.netPct, 2) };
    case "pips":
      return f.grossPips === null
        ? { text: "—", tone: "text-muted-foreground", why: MIXED_STEPS(f) }
        : { text: stepsUnit(stepsOf(f)).full(f.grossPips), tone: shownTone(f.grossPips, 1) };
    default:
      return f.netR === null ? { text: "—", tone: "text-muted-foreground", why: "no trades with R" } : { text: formatR(f.netR), tone: resultTone ?? shownTone(f.netR, 2) };
  }
}

function Net({ f, className, byResult = false }: { f: PeriodFigures; className?: string; byResult?: boolean }) {
  const mode = useMode();
  const n = netOf(f, mode, byResult);
  return (
    <span className={cn("tabular-nums", n.tone, className)}>
      {n.text}
      {n.why ? <span className="type-label ml-1.5 font-normal text-muted-foreground">{n.why}</span> : null}
    </span>
  );
}

function Stat({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">
        {children}
        {note ? <span className="type-label block font-normal text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  );
}

/**
 * A day's or week's stats grid (the lab's `StatsGrid`, on real trades): gross is before costs, so it
 * is money in R mode, never R; rates say how many trades they used; money is masked in privacy.
 */
export function PeriodStatsGrid({ f }: { f: PeriodFigures }) {
  const mode = useMode();
  const symbol = f.currency ? CURRENCY_SYMBOL[f.currency] : null;
  const money = (v: number | null) => (v === null || !symbol ? "—" : mode === "privacy" ? MASK : formatMoney(v, symbol, { signed: false }));
  const ofR = f.withR < f.trades ? ` with R` : "";
  // The period's own unit and step (V1.2 P0-2); a mix reads "—" with its reason in view.
  const w = instrumentWords({ unit: (f.sizeUnit ?? undefined) as Instrument["unit"], stepName: (f.stepName ?? undefined) as Instrument["stepName"] });
  return (
    <dl className="grid max-w-[720px] grid-cols-2 content-start gap-x-6 gap-y-3 sm:grid-cols-4">
      <Stat label="Total trades" note={f.missed ? `+${f.missed} missed` : undefined}>
        {f.trades}
      </Stat>
      {mode === "pips" ? (
        <Stat label={f.grossPips === null ? "Gross pips, ticks or points" : `Gross ${w.steps}`} note={f.grossPips === null ? MIXED_STEPS(f) : undefined}>
          {f.grossPips === null ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <span className={signTone(roundTo(f.grossPips, 1))}>{stepsUnit(w.steps).full(f.grossPips)}</span>
          )}
        </Stat>
      ) : (
        <Stat label="Gross P&L">
          {f.grossMoney === null || !symbol ? "—" : mode === "privacy" ? MASK : <span className={shownTone(f.grossMoney, 2)}>{formatMoney(f.grossMoney, symbol)}</span>}
        </Stat>
      )}
      <Stat label="Winners / losers" note={f.breakevens ? `${f.breakevens} BE` : undefined}>
        {f.wins} / {f.losses}
      </Stat>
      <Stat label={mode === "currency" || !symbol ? "Commissions" : `Commissions (${symbol})`}>{money(f.commission)}</Stat>
      <Stat label="Win rate" note={f.winRatePct === null ? undefined : `of ${f.withR}${ofR}`}>
        {f.winRatePct === null ? <span className="text-muted-foreground">—</span> : `${Math.round(f.winRatePct)}%`}
      </Stat>
      <Stat label="Volume" note={f.volume === null ? MIXED_UNITS(f) : undefined}>
        {f.volume === null ? (
          // V1.2 P0-2: lots, contracts and shares are never added together.
          <span className="text-muted-foreground">—</span>
        ) : (
          <>
            <span className="type-price">{mode === "privacy" ? MASK : w.sizeNumber(f.volume)}</span>
            <span className="type-label ml-1 font-normal text-muted-foreground">{w.units}</span>
          </>
        )}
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
      <Stat label={mode === "currency" || !symbol ? "Swap" : `Swap (${symbol})`}>{money(f.swap)}</Stat>
    </dl>
  );
}

function Disclosure({ ref, open, onToggle, controls, children }: { ref?: React.Ref<HTMLButtonElement>; open: boolean; onToggle: () => void; controls: string; children: ReactNode }) {
  return (
    <button
      ref={ref}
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

/** Compact execution summary pills replacing a 2-point straight sparkline on 1-trade days (P1-3, D3). */
function SingleTradeSummary({ trade, timeZone }: { trade: TradeListRow; timeZone: string }) {
  const openedTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(new Date(trade.openedAt));
  return (
    <div aria-label="Execution summary" className="flex flex-col justify-center gap-2.5 rounded-lg bg-raised/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <RatingCell t={trade} />
        <Link
          href={`/trades/${trade.id}` as Route}
          className="type-body font-medium underline decoration-border underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pairLabel(trade.symbol)}
        </Link>
        <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-muted-foreground">{sideLabel(trade.direction)}</span>
        <span className="type-label ml-auto tabular-nums text-muted-foreground">{openedTime}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {trade.discretionary ? (
          <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-muted-foreground">
            {trade.modelName ? `${trade.modelName} · Discretionary` : "Discretionary"}
          </span>
        ) : trade.modelName ? (
          <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-foreground">{trade.modelName}</span>
        ) : (
          <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-muted-foreground">No model</span>
        )}
        {trade.window ? <span className="type-label rounded-sm bg-surface px-2 py-0.5 tabular-nums text-muted-foreground">{rangeLabel(trade.window)}</span> : null}
        {trade.tradeType === "missed" ? <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-muted-foreground">Missed</span> : null}
      </div>
    </div>
  );
}

/** A day card (design-direction §2.3) on real trades: date and net over the day's running result and stats; expanded, its trades. */
export function LiveDayCard({ day, defaultOpen = false, table, insights = [] }: { day: LiveDay; defaultOpen?: boolean; table: TableProps; insights?: readonly Insight[] }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  // A calendar jump (#day-…) opens this card and moves focus to it.
  useEffect(() => {
    const go = () => {
      if (window.location.hash !== `#day-${day.key}`) return;
      setOpen(true);
      toggle.current?.focus();
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [day.key]);
  const mode = useMode();
  const symbol = day.figures.currency ? CURRENCY_SYMBOL[day.figures.currency] : "";
  // The curve follows the mode; R needs trades with R, so without them it is shown in money.
  const inR = (mode === "r" || mode === "privacy") && day.figures.withR > 0;
  const unit = mode === "pips" ? stepsUnit(stepsOf(day.figures)) : inR ? unitFor("r") : mode === "privacy" ? MONEY_HIDDEN : mode === "percent" ? unitFor("percent") : moneyUnit(symbol);
  const noPct = mode === "percent" && day.figures.netPct === null;
  const curve = day.curve.map((p) => ({
    time: p.time,
    label: p.label,
    value: mode === "pips" ? p.pips : inR ? (p.r ?? 0) : mode === "percent" ? (p.money / day.figures.startBalance) * 100 : p.money,
  }));
  return (
    <article id={`day-${day.key}`} aria-labelledby={`${id}-title`} className="card-surface flex scroll-mt-4 flex-col gap-4 p-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id={`${id}-title`} className="contents">
          <Disclosure ref={toggle} open={open} onToggle={() => setOpen((o) => !o)} controls={`${id}-trades`}>
            {day.dateLabel}
          </Disclosure>
        </h2>
        <p className="type-label text-muted-foreground">
          Net <Net f={day.figures} byResult className="text-base font-semibold" />
        </p>
        <div className="ml-auto">
          <DayInsightsButton insights={insights} dayLabel={day.dateLabel} />
        </div>
      </header>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(320px,520px)_minmax(0,1fr)] lg:items-center">
        {day.rows.length === 1 ? (
          <SingleTradeSummary trade={day.rows[0]!} timeZone={table.timeZone} />
        ) : (
          <figure className="flex flex-col gap-1">
            {noPct ? (
              <div className="type-label flex h-[140px] items-center text-muted-foreground">No % with accounts in different currencies</div>
            ) : curve.length > 1 ? (
              <RunningPnlChart points={curve} unit={unit} result={day.figures.result} className="h-[140px]" />
            ) : (
              <div className="type-label flex h-[140px] items-center text-muted-foreground">No closed trades</div>
            )}
            <figcaption className="type-micro text-muted-foreground">First entry, then the day&apos;s result at each close</figcaption>
          </figure>
        )}
        <PeriodStatsGrid f={day.figures} />
      </div>
      <div id={`${id}-trades`} hidden={!open}>
        <LiveTradeTable rows={day.rows} timeZone={table.timeZone} currencyOf={table.currencyOf} opened="time" bare />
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
 * when it has trades), daily bars and the week's stats, and its Discipline score from the week's
 * stored grades (4C-ii; shown once a trade in it is graded); expanded, its trades.
 */
export function LiveWeekCard({ week, defaultOpen = false, today, table }: { week: LiveWeek; defaultOpen?: boolean; today: string; table: TableProps }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const mode = useMode();
  const symbol = week.figures.currency ? CURRENCY_SYMBOL[week.figures.currency] : "";
  const inR = mode === "r" || mode === "privacy";
  const discipline = disciplineOfRatings(week.rows.filter((t) => t.tradeType === "live").map((t) => t.rating));
  // A week that mixes steps never draws pips and ticks on one axis: its bars read in R (V1.2 P0-2).
  const pipsMixed = mode === "pips" && week.figures.grossPips === null;
  const barUnit = mode === "pips" && !pipsMixed ? stepsUnit(stepsOf(week.figures)) : inR || pipsMixed ? unitFor("r") : mode === "percent" ? unitFor("percent") : moneyUnit(symbol);
  const bars = week.days.map((d) => {
    const f = d.figures;
    const value = !f ? null : mode === "pips" && !pipsMixed ? f.grossPips : inR || pipsMixed ? f.netR : mode === "percent" ? f.netPct : f.netMoney;
    return {
      day: d.short,
      r: f?.netR ?? 0,
      trades: d.trades,
      value: value ?? 0,
      missing: f && value === null ? (inR ? "no trades with R" : "accounts in different currencies") : undefined,
      result: f?.result ?? undefined,
    };
  });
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
      <ol className={cn("grid gap-2", week.days.length > 5 ? "grid-cols-2 sm:grid-cols-6 lg:grid-cols-7" : "grid-cols-2 sm:grid-cols-5")} aria-label={`${week.label}, by day`}>
        {week.days.map((d) => {
          const n = d.figures ? netOf(d.figures, mode, true) : null;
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(320px,520px)_minmax(0,1fr)]">
        {pipsMixed ? <p className="type-label text-muted-foreground">Bars in R: this week&apos;s trades use different steps.</p> : null}
        <DailyRBars data={bars} unit={mode === "privacy" && !inR ? MONEY_HIDDEN : barUnit} className="h-[184px]" allTicks />
        <div className="flex flex-col gap-5">
          <PeriodStatsGrid f={week.figures} />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4">
            <p className="type-label text-muted-foreground">Discipline score</p>
            {discipline.score === null ? (
              <p className="type-label text-muted-foreground">No graded trades</p>
            ) : (
              <>
                <p className="text-sm font-semibold tabular-nums">
                  {Math.round(discipline.score)}
                  <span className="type-label ml-1.5 font-normal text-muted-foreground">of {plural(discipline.graded, "graded trade")}</span>
                </p>
                <ScoreBar value={Math.round(discipline.score)} label={`Discipline score, ${week.label}`} ticks={false} className="max-w-72 flex-1" />
              </>
            )}
          </div>
        </div>
      </div>
      <div id={`${id}-trades`} hidden={!open}>
        <LiveTradeTable rows={week.rows} timeZone={table.timeZone} currencyOf={table.currencyOf} opened="day-time" bare />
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
  const mode = useMode();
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
                            {netOf(day.figures, mode, true).text} · {plural(day.figures.trades, "trade")}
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
      <p className="type-micro text-muted-foreground">Earlier months: scroll the cards, or use Table.</p>
    </section>
  );
}

/** The one hero of the Day and Week views: net over the trades shown (all time, newest 500). */
export function AllTimeHero({ f, capped, scope }: { f: PeriodFigures; capped: boolean; scope?: string }) {
  const mode = useMode();
  const n = netOf(f, mode);
  return (
    <section aria-labelledby="period-net" className="card-surface flex flex-col gap-1 p-5">
      <h2 id="period-net" className="type-label text-muted-foreground">
        {mode === "pips" ? (f.grossPips === null ? "Gross pips, ticks or points" : `Gross ${stepsOf(f)}`) : "Net result"} · {scope ?? (capped ? "recent trades" : "all time")}
      </h2>
      <p className={cn("type-kpi-hero tabular-nums", n.tone)}>{n.text}</p>
      {n.why ? <p className="type-label text-muted-foreground">No figure: {n.why}.</p> : null}
      <p className="type-label text-muted-foreground tabular-nums">
        {plural(f.trades, "trade")} · {f.wins} W · {f.breakevens} BE · {f.losses} L{f.withR < f.trades ? ` · ${f.withR} with R` : ""}
      </p>
      {capped ? <p className="type-label text-muted-foreground">Your newest 500 trades, whole weeks only. Older trades are in the Table view.</p> : null}
    </section>
  );
}

export type LiveTradesView = "day" | "week" | "table";

function LiveViewTabsNav({
  view,
  hrefs,
  query,
}: {
  view: LiveTradesView;
  hrefs: Readonly<Record<LiveTradesView, string>>;
  query: string;
}) {
  const views: readonly { id: LiveTradesView; label: string }[] = [
    { id: "day", label: "Day" },
    { id: "week", label: "Week" },
    { id: "table", label: "Table" },
  ];
  return (
    <nav aria-label="Trades view" className="inline-flex h-8 items-center gap-0.5 self-start rounded-md bg-raised p-0.5">
      {views.map((v) => {
        const href = (query ? `${hrefs[v.id]}?${query}` : hrefs[v.id]) as Route;
        return (
          <Link
            key={v.id}
            href={href}
            aria-current={v.id === view ? "page" : undefined}
            className={cn(
              "inline-flex h-7 items-center rounded-sm px-3 text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
              v.id === view ? "segment-active" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {v.label}
          </Link>
        );
      })}
    </nav>
  );
}

function LiveViewTabsWithParams({ view, hrefs }: { view: LiveTradesView; hrefs: Readonly<Record<LiveTradesView, string>> }) {
  const searchParams = useSearchParams();
  return <LiveViewTabsNav view={view} hrefs={hrefs} query={searchParams.toString()} />;
}

/** Day · Week · Table on the real Trades pages: each view is its own page, preserving active URL filters. */
export function LiveViewTabs({ view, hrefs }: { view: LiveTradesView; hrefs: Readonly<Record<LiveTradesView, string>> }) {
  return (
    <Suspense fallback={<LiveViewTabsNav view={view} hrefs={hrefs} query="" />}>
      <LiveViewTabsWithParams view={view} hrefs={hrefs} />
    </Suspense>
  );
}

/** The Day or Week view's body: the cards, with the hero and calendar beside them. */
export function LivePeriodsView({
  view,
  days,
  weeks,
  total,
  capped,
  scope,
  today,
  table,
  dayHref,
  insights,
}: {
  view: "day" | "week";
  days: readonly LiveDay[];
  weeks: readonly LiveWeek[];
  total: PeriodFigures;
  capped: boolean;
  /** What the header's filters and dates cover, in place of "all time" (5A). */
  scope?: string;
  today: string;
  table: TableProps;
  dayHref: string;
  /** The day cards' insights by close day (5E-ii); absent when they couldn't be worked out. */
  insights?: Readonly<Record<string, readonly Insight[]>>;
}) {
  return (
    <Mixed.Provider value={total.currency === null}>
      {/* The hero and calendar come first, so below the wide breakpoint they sit on top and keyboard users reach them first. */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <aside className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:sticky xl:top-20 xl:col-start-2 xl:row-start-1 xl:grid-cols-1">
          <AllTimeHero f={total} capped={capped} scope={scope} />
          <LiveMiniCalendar days={days} dayHref={dayHref} />
        </aside>
        <div className="flex flex-col gap-4 xl:col-start-1 xl:row-start-1">
          {view === "day"
            ? days.map((d, i) => <LiveDayCard key={d.key} day={d} defaultOpen={i === 0} table={table} insights={insights?.[d.key]} />)
            : weeks.map((w, i) => <LiveWeekCard key={w.key} week={w} defaultOpen={i === 0} today={today} table={table} />)}
        </div>
      </div>
    </Mixed.Provider>
  );
}
