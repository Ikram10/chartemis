"use client";

import type { Route } from "next";
import { useLinkStatus } from "next/link";
import Link from "@/components/ui/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createContext, Suspense, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { instrumentWords, type Insight, type Instrument } from "@chartemis/core";
import { RunningPnlChart } from "@/components/charts/running-pnl-chart";
import { DayInsightsButton } from "@/components/insights/insight-list";
import { DailyRBars } from "@/components/charts/series-charts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatR, roundTo } from "@/lib/format";
import type { LiveDay, LiveWeek, PeriodFigures } from "@/lib/trades/periods";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";
import { listWords } from "@/lib/steps";
import { formatMoney, MASK, MONEY_HIDDEN, stepsUnit, unitFor, useShownMode, type Unit, type ViewMode } from "@/lib/view-mode";
import { LiveTradeTable } from "./live-trade-table";
import { ScoreBar } from "@/components/charts/score-radar";
import { isSmallSample, LowSamplePill, SMALL_SAMPLE } from "@/components/sample-size";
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
export function PeriodStatsGrid({ f, premium = false }: { f: PeriodFigures; premium?: boolean }) {
  const mode = useMode();
  const symbol = f.currency ? CURRENCY_SYMBOL[f.currency] : null;
  const money = (v: number | null) => (v === null || !symbol ? "—" : mode === "privacy" ? MASK : formatMoney(v, symbol, { signed: false }));
  const ofR = f.withR < f.trades ? ` with R` : "";
  // The period's own unit and step (V1.2 P0-2); a mix reads "—" with its reason in view.
  const w = instrumentWords({ unit: (f.sizeUnit ?? undefined) as Instrument["unit"], stepName: (f.stepName ?? undefined) as Instrument["stepName"] });
  return (
    <dl
      className={cn(
        "grid grid-cols-2 content-start",
        premium ? "gap-x-5 gap-y-3.5 @[440px]:grid-cols-4" : "max-w-[720px] gap-x-6 gap-y-3 sm:grid-cols-4",
      )}
    >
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
          {f.grossMoney === null || !symbol ? "—" : mode === "privacy" ? MASK : <span className={cn("whitespace-nowrap", shownTone(f.grossMoney, 2))}>{formatMoney(f.grossMoney, symbol)}</span>}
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

function Disclosure({
  ref,
  open,
  onToggle,
  controls,
  className,
  children,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  open: boolean;
  onToggle: () => void;
  controls: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cn("inline-flex items-center gap-2 rounded-sm text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <ChevronRight aria-hidden strokeWidth={1.5} className={cn("size-4 shrink-0 transition-transform duration-(--duration-ui)", open && "rotate-90")} />
      {children}
    </button>
  );
}

interface TableProps {
  readonly timeZone: string;
  readonly currencyOf: Readonly<Record<string, string>>;
  readonly startBalanceOf?: Readonly<Record<string, number>>;
  readonly tradeHref?: (row: TradeListRow) => string | null;
  readonly gradeHref?: (row: TradeListRow) => string | null;
}

/** A day card (design-direction §2.3) on real trades: date and net over the day's running result and stats; expanded, its trades. */
export function LiveDayCard({
  day,
  defaultOpen = false,
  table,
  insights = [],
  premium = false,
  focusRequest = null,
  onHashSelect,
}: {
  day: LiveDay;
  defaultOpen?: boolean;
  table: TableProps;
  insights?: readonly Insight[];
  /** Opt-in S2B premium Trades Day presentation. */
  premium?: boolean;
  /** Bumped when the user clicks the same day repeatedly in the Calendar so it re-expands, scrolls and focuses. */
  focusRequest?: { readonly key: string; readonly seq: number } | null;
  /** Notifies the parent when a direct hash or browser Back/Forward lands on this day. */
  onHashSelect?: (key: string) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const articleRef = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  // A calendar jump (#day-…) opens this card and moves focus to it.
  useEffect(() => {
    const go = () => {
      if (window.location.hash !== `#day-${day.key}`) return;
      setOpen(true);
      onHashSelect?.(day.key);
      toggle.current?.focus();
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [day.key, onHashSelect]);

  // Handle repeated Calendar clicks on the already-active hash (browsers don't fire hashchange).
  const [prevFocusSeq, setPrevFocusSeq] = useState(0);
  if (premium && focusRequest && focusRequest.key === day.key && focusRequest.seq !== prevFocusSeq) {
    setPrevFocusSeq(focusRequest.seq);
    setOpen(true);
  }
  useEffect(() => {
    if (!premium || !focusRequest || focusRequest.key !== day.key) return;
    articleRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
    toggle.current?.focus();
  }, [premium, focusRequest, day.key]);

  const mode = useMode();
  const symbol = day.figures.currency ? CURRENCY_SYMBOL[day.figures.currency] : "";
  // The curve follows the mode; R needs trades with R, so without them it is shown in money.
  const inR = (mode === "r" || mode === "privacy") && day.figures.withR > 0;
  const unit = mode === "pips" ? stepsUnit(stepsOf(day.figures)) : inR ? unitFor("r") : mode === "privacy" ? MONEY_HIDDEN : mode === "percent" ? unitFor("percent") : moneyUnit(symbol);
  const noPct = mode === "percent" && day.figures.netPct === null;
  const noMoney = !inR && mode !== "pips" && mode !== "percent" && (day.figures.currency === null || day.figures.netMoney === null);
  const curve = day.curve.map((p) => ({
    time: p.time,
    label: p.label,
    value: mode === "pips" ? p.pips : inR ? (p.r ?? 0) : mode === "percent" ? (p.money / day.figures.startBalance) * 100 : p.money,
  }));

  if (premium) {
    return (
      <article
        ref={articleRef}
        id={`day-${day.key}`}
        aria-labelledby={`${id}-title`}
        data-day-card="s2b"
        data-expanded={open ? "true" : "false"}
        className="card-surface @container flex scroll-mt-20 flex-col gap-4 p-4 sm:gap-5 sm:p-5"
      >
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-hairline pb-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id={`${id}-title`} className="contents">
              <Disclosure
                ref={toggle}
                open={open}
                onToggle={() => setOpen((o) => !o)}
                controls={`${id}-trades`}
                className="type-card-title max-sm:min-h-11 pointer-coarse:min-h-11"
              >
                {day.dateLabel}
              </Disclosure>
            </h2>
            <span className="type-label text-muted-foreground tabular-nums">
              {plural(day.figures.trades, "trade")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p className="flex items-baseline gap-2">
              <span className="type-label text-muted-foreground">Net</span>
              <Net f={day.figures} byResult className="type-figure font-semibold" />
            </p>
            <DayInsightsButton insights={insights} dayLabel={day.dateLabel} premium />
          </div>
        </header>

        <div
          data-day-summary="s2b"
          className="grid grid-cols-1 gap-5 @[720px]:grid-cols-[minmax(280px,1fr)_minmax(0,1fr)] @[1020px]:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] @[1500px]:grid-cols-[minmax(440px,680px)_minmax(0,1fr)] @[720px]:items-center @[720px]:gap-6"
        >
          <figure data-day-chart="s2b" className="flex min-w-0 flex-col gap-1.5 overflow-hidden">
            {curve.length <= 1 ? (
              <div data-day-chart-unavailable="s2b" className="type-label flex h-[160px] items-center text-muted-foreground">
                No closed trades
              </div>
            ) : noPct ? (
              <div data-day-chart-unavailable="s2b" className="type-label flex h-[160px] items-center text-muted-foreground">
                No % with accounts in different currencies
              </div>
            ) : noMoney ? (
              <div data-day-chart-unavailable="s2b" className="type-label flex h-[160px] items-center text-muted-foreground">
                {day.figures.withR === 0 && (mode === "r" || mode === "privacy")
                  ? "No R figures and accounts use different currencies"
                  : "No monetary chart with accounts in different currencies"}
              </div>
            ) : (
              <RunningPnlChart points={curve} unit={unit} result={day.figures.result} className="h-[160px] w-full min-w-0 overflow-hidden" premium />
            )}
            <figcaption className="type-micro text-muted-foreground">First entry, then the day&apos;s result at each close</figcaption>
          </figure>
          <div className="min-w-0 max-w-[960px]">
            <PeriodStatsGrid f={day.figures} premium />
          </div>
        </div>

        <div id={`${id}-trades`} hidden={!open} className="border-t border-hairline pt-4">
          {open ? <LiveTradeTable
            rows={day.rows}
            timeZone={table.timeZone}
            currencyOf={table.currencyOf}
            startBalanceOf={table.startBalanceOf}
            tradeHref={table.tradeHref}
            gradeHref={table.gradeHref}
            opened="time"
            bare
            premiumPeriod="s2b"
          /> : null}
        </div>
      </article>
    );
  }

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
        <PeriodStatsGrid f={day.figures} />
      </div>
      <div id={`${id}-trades`} hidden={!open}>
        {open ? <LiveTradeTable rows={day.rows} timeZone={table.timeZone} currencyOf={table.currencyOf} startBalanceOf={table.startBalanceOf} opened="time" bare /> : null}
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
export function LiveWeekCard({
  week,
  defaultOpen = false,
  today,
  table,
  premium = false,
  selectedDay = null,
  onSelectDay,
}: {
  week: LiveWeek;
  defaultOpen?: boolean;
  today: string;
  table: TableProps;
  premium?: boolean;
  selectedDay?: string | null;
  onSelectDay?: (key: string) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const mode = useMode();
  const symbol = week.figures.currency ? CURRENCY_SYMBOL[week.figures.currency] : "";
  const inR = mode === "r" || mode === "privacy";
  const discipline = disciplineOfRatings(week.rows.filter((t) => t.tradeType === "live").map((t) => t.rating));
  const disciplineGreyed = discipline.score !== null && isSmallSample(discipline.graded);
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

  if (premium) {
    const dayTiles = (
      <ol
        data-week-tiles="s2a"
        className={cn(
          "grid gap-2 sm:gap-2.5",
          week.days.length > 5 ? "grid-cols-2 @[520px]:grid-cols-4 @[760px]:grid-cols-7" : "grid-cols-2 @[520px]:grid-cols-5",
        )}
        aria-label={`${week.label}, by day`}
      >
        {week.days.map((d) => {
          const n = d.figures ? netOf(d.figures, mode, true) : null;
          const isToday = d.key === today;
          const isSelected = selectedDay === d.key;
          const hasResult = Boolean(d.figures?.result);
          const missingRTraded = Boolean(d.figures && !d.figures.result);
          const tileSurface = hasResult
            ? TILE[d.figures!.result!]
            : missingRTraded
              ? "bg-raised ring-1 ring-inset ring-border"
              : "ring-1 ring-inset ring-hairline";
          return (
            <li key={d.key} className="min-w-0">
              <button
                type="button"
                data-week-day-tile={d.key}
                data-selected={isSelected ? "true" : undefined}
                aria-pressed={isSelected}
                aria-current={isToday ? "date" : undefined}
                onClick={() => onSelectDay?.(d.key)}
                className={cn(
                  "flex min-h-[84px] w-full flex-col items-end justify-between rounded-md p-2.5 text-right outline-none transition-colors duration-(--duration-ui) hover:bg-(--ct-state-hover) focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[92px]",
                  tileSurface,
                  isSelected && "outline-2 -outline-offset-2 outline-foreground",
                )}
              >
                <span className="flex w-full items-center justify-between gap-1">
                  <span
                    className={cn(
                      "type-micro tabular-nums",
                      isToday
                        ? "rounded-full bg-foreground px-1.5 py-0.5 font-semibold text-background"
                        : "text-muted-foreground",
                    )}
                  >
                    {d.label}
                    {isToday ? <span className="sr-only"> (today)</span> : null}
                  </span>
                </span>
                {n ? (
                  <span className="flex w-full min-w-0 flex-col items-end gap-0.5">
                    <span className={cn("w-full truncate text-sm leading-tight font-semibold tabular-nums", n.tone)} title={n.text}>
                      {n.text}
                    </span>
                    <span className="type-micro text-muted-foreground tabular-nums">
                      {missingRTraded && mode === "r" ? `No R · ${plural(d.trades, "trade")}` : plural(d.trades, "trade")}
                    </span>
                  </span>
                ) : d.key > today ? (
                  <span className="sr-only">Upcoming day</span>
                ) : (
                  <span className="type-micro text-muted-foreground">No trades</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    );

    const chartBlock = (
      <div className="flex min-w-0 flex-col gap-2 overflow-hidden">
        {pipsMixed ? <p className="type-label text-muted-foreground">Bars in R: this week&apos;s trades use different steps.</p> : null}
        <DailyRBars data={bars} unit={mode === "privacy" && !inR ? MONEY_HIDDEN : barUnit} className="h-[192px] w-full min-w-0 overflow-hidden" allTicks premium />
      </div>
    );

    const statsAndDiscipline = (
      <div className="flex min-w-0 flex-col justify-between gap-4">
        <PeriodStatsGrid f={week.figures} premium />
        <div data-week-discipline="s2a" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline pt-3.5">
          <p className="type-label text-muted-foreground">Discipline score</p>
          {discipline.score === null ? (
            <p className="type-label text-muted-foreground">No graded trades</p>
          ) : (
            <>
              <p className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-semibold tabular-nums", disciplineGreyed && "text-muted-foreground")}>
                <span>{Math.round(discipline.score)}</span>
                <span className="type-label font-normal text-muted-foreground">of {plural(discipline.graded, "graded trade")}</span>
                {disciplineGreyed ? <LowSamplePill text={`Greyed under ${SMALL_SAMPLE} graded trades: too few to read as a pattern.`} /> : null}
              </p>
              <ScoreBar
                value={Math.round(discipline.score)}
                label={`Discipline score, ${week.label}`}
                ticks={false}
                greyed={disciplineGreyed}
                className="min-w-28 max-w-72 flex-1"
              />
            </>
          )}
        </div>
      </div>
    );

    return (
      <article
        aria-labelledby={`${id}-title`}
        data-week-card="s2a"
        data-expanded={open ? "true" : "false"}
        className="card-surface @container flex flex-col gap-4 p-4 sm:gap-5 sm:p-5"
      >
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-hairline pb-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id={`${id}-title`} className="contents">
              <Disclosure
                open={open}
                onToggle={() => setOpen((o) => !o)}
                controls={`${id}-trades`}
                className="type-card-title max-sm:min-h-11 pointer-coarse:min-h-11"
              >
                {week.label}
              </Disclosure>
            </h2>
            <span className="type-label text-muted-foreground tabular-nums">
              {plural(week.figures.trades, "trade")}
            </span>
          </div>
          <p className="flex items-baseline gap-2">
            <span className="type-label text-muted-foreground">Net</span>
            <Net f={week.figures} className="type-figure font-semibold" />
          </p>
        </header>

        {/* Single-DOM responsive grid: below 720px stacked; 720–1499px day tiles full-width over chart+stats; >=1500px (ultrawide) 2-region band so tiles never over-stretch. */}
        <div className="grid grid-cols-1 gap-5 @[720px]:grid-cols-[minmax(280px,1.05fr)_minmax(0,1fr)] @[1020px]:grid-cols-[minmax(340px,460px)_minmax(0,1fr)] @[1500px]:grid-cols-[minmax(0,1.35fr)_minmax(440px,0.85fr)] @[1500px]:items-start @[1500px]:gap-x-6 @[1500px]:gap-y-5">
          <div className="min-w-0 @[720px]:col-span-2 @[1500px]:col-span-1 @[1500px]:col-start-1 @[1500px]:row-start-1">
            {dayTiles}
          </div>
          <div className="min-w-0 @[720px]:col-start-1 @[720px]:row-start-2 @[1500px]:col-start-1 @[1500px]:row-start-2">
            {chartBlock}
          </div>
          <div className="min-w-0 @[720px]:col-start-2 @[720px]:row-start-2 @[1500px]:col-start-2 @[1500px]:row-start-1 @[1500px]:row-span-2 @[1500px]:border-l @[1500px]:border-hairline @[1500px]:pl-6">
            {statsAndDiscipline}
          </div>
        </div>

        <div id={`${id}-trades`} hidden={!open} className="border-t border-hairline pt-4">
          {open ? <LiveTradeTable
            rows={week.rows}
            timeZone={table.timeZone}
            currencyOf={table.currencyOf}
            startBalanceOf={table.startBalanceOf}
            tradeHref={table.tradeHref}
            gradeHref={table.gradeHref}
            opened="day-time"
            bare
            premiumWeek
          /> : null}
        </div>
      </article>
    );
  }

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
        {open ? <LiveTradeTable rows={week.rows} timeZone={table.timeZone} currencyOf={table.currencyOf} startBalanceOf={table.startBalanceOf} opened="day-time" bare /> : null}
      </div>
    </article>
  );
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
/** Not by colour alone: a win is underlined solid, a loss dashed, a breakeven dotted. */
const UNDERLINE = { win: "decoration-solid", loss: "decoration-dashed", breakeven: "decoration-dotted" } as const;

/**
 * The month of the newest trading day, Monday first, with Previous/Next month navigation (P2-5).
 * Traded days are underlined by result and jump to their day card.
 */
export function LiveMiniCalendar({
  days,
  dayHref,
  dayQuery = "",
  shownMonth = null,
  today,
  selectedDay = null,
  onSelectDay,
  premium = false,
  variant = "s2a",
}: {
  days: readonly CalendarDay[];
  dayHref: string;
  /** The month to open on; the newest with trades when absent. */
  shownMonth?: string | null;
  /** Optional query string (e.g. `design=premium` and active URL filters) preserved on premium Calendar links. */
  dayQuery?: string;
  today?: string;
  selectedDay?: string | null;
  onSelectDay?: (key: string) => void;
  premium?: boolean;
  variant?: "s2a" | "s2b";
}) {
  const mode = useMode();
  const months = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const d of days) {
      const m = d.key.slice(0, 7);
      if (!seen.has(m)) {
        seen.add(m);
        out.push(m);
      }
    }
    return out;
  }, [days]);
  const [selected, setSelected] = useState<string | null>(() => {
    const targetMonth = selectedDay?.slice(0, 7) ?? shownMonth;
    return targetMonth && months.includes(targetMonth) ? targetMonth : null;
  });
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [prevSelectedDay, setPrevSelectedDay] = useState<string | null>(selectedDay);
  if (selectedDay !== prevSelectedDay) {
    setPrevSelectedDay(selectedDay);
    setHoveredKey(null);
    setFocusedKey(null);
    if (selectedDay) {
      const targetMonth = selectedDay.slice(0, 7);
      if (months.includes(targetMonth)) {
        setSelected(targetMonth);
      }
    }
  }
  if (!months.length) return null;
  // The Day view lists one month at a time and opens on the newest: any other month is named in the link.
  const hrefOfDay = (key: string) => {
    const q = new URLSearchParams(dayQuery);
    q.delete("month");
    if (key.slice(0, 7) !== months[0]) q.set("month", key.slice(0, 7));
    return `${dayHref}${q.size ? `?${q}` : ""}#day-${key}` as Route;
  };
  const idx = selected && months.includes(selected) ? months.indexOf(selected) : 0;
  const month = months[idx]!;
  const hasPrev = idx < months.length - 1;
  const hasNext = idx > 0;
  const [y, m] = month.split("-").map(Number) as [number, number];
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const monthDays = days.filter((d) => d.key.startsWith(month));
  const traded = new Map(monthDays.map((d) => [Number(d.key.slice(8)), d]));
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const title = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));

  if (premium) {
    const selectedInMonth = selectedDay && selectedDay.startsWith(month) ? selectedDay : null;
    const activeInspectKey = hoveredKey ?? focusedKey ?? selectedInMonth;
    const inspectedDay = activeInspectKey ? monthDays.find((d) => d.key === activeInspectKey) ?? null : null;
    const inspectedSummary = inspectedDay
      ? `${inspectedDay.dateLabel}: ${netOf(inspectedDay.figures, mode, true).text} · ${plural(inspectedDay.figures.trades, "trade")}`
      : null;

    const navigateMonth = (nextMonth: string) => {
      setSelected(nextMonth);
      setHoveredKey(null);
      setFocusedKey(null);
    };

    return (
      <section
        aria-labelledby="mini-calendar"
        data-trades-calendar={variant}
        onMouseLeave={() => setHoveredKey(null)}
        className="card-surface flex flex-col gap-3 p-4 max-sm:px-2.5 pointer-coarse:px-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!hasPrev}
            aria-label="Previous month"
            className="max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
            onClick={() => hasPrev && navigateMonth(months[idx + 1]!)}
          >
            <ChevronLeft aria-hidden strokeWidth={1.5} />
          </Button>
          <h2 id="mini-calendar" className="type-card-title text-center" aria-live="polite">
            {title}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!hasNext}
            aria-label="Next month"
            className="max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
            onClick={() => hasNext && navigateMonth(months[idx - 1]!)}
          >
            <ChevronRight aria-hidden strokeWidth={1.5} />
          </Button>
        </div>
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
                  if (dom === null) return <td key={`b${j}`} aria-hidden="true" />;
                  const day = traded.get(dom);
                  const dayKey = `${month}-${String(dom).padStart(2, "0")}`;
                  const isToday = today === dayKey;
                  const isSelected = selectedDay === dayKey;
                  const result = day?.figures.result ?? null;
                  return (
                    <td key={dom} data-calendar-day={dom} aria-current={isToday ? "date" : undefined} className="py-0.5 max-sm:py-0 pointer-coarse:py-0">
                      {day ? (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Link
                                href={hrefOfDay(day.key)}
                                data-calendar-day-link={day.key}
                                data-selected={isSelected ? "true" : undefined}
                                onFocus={() => setFocusedKey(day.key)}
                                onBlur={() => setFocusedKey((k) => (k === day.key ? null : k))}
                                onMouseEnter={() => setHoveredKey(day.key)}
                                onMouseLeave={() => setHoveredKey((k) => (k === day.key ? null : k))}
                                onClick={() => {
                                  setHoveredKey(null);
                                  onSelectDay?.(day.key);
                                }}
                              />
                            }
                            aria-label={`${day.dateLabel}: ${result ?? "no R"}, ${plural(day.figures.trades, "trade")}`}
                            className={cn(
                              "type-label inline-flex size-7 items-center justify-center rounded-sm font-semibold tabular-nums underline decoration-2 underline-offset-4 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring max-sm:size-11 pointer-coarse:size-11",
                              result ? [UNDERLINE[result], TONE[result]] : "decoration-dotted",
                              isToday && !isSelected && "ring-1 ring-inset ring-foreground/45",
                              isSelected && "outline-2 -outline-offset-2 outline-foreground",
                            )}
                          >
                            {dom}
                            {isToday ? <span className="sr-only"> (today)</span> : null}
                          </TooltipTrigger>
                          <TooltipContent>
                            <span className="tabular-nums">
                              {netOf(day.figures, mode, true).text} · {plural(day.figures.trades, "trade")}
                            </span>
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <span
                          className={cn(
                            "type-label inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground tabular-nums max-sm:size-11 pointer-coarse:size-11",
                            isToday && "ring-1 ring-inset ring-foreground/45 text-foreground",
                          )}
                        >
                          {dom}
                          {isToday ? <span className="sr-only"> (today)</span> : null}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {months.length > 1 ? (
          <p className="type-micro text-center text-muted-foreground">Use arrows to browse months, or switch to Table.</p>
        ) : null}
        <p
          aria-live="polite"
          data-trades-calendar-readout={variant}
          className={cn(
            "type-micro text-muted-foreground tabular-nums",
            inspectedSummary ? "border-t border-hairline pt-2" : "sr-only",
          )}
        >
          {inspectedSummary ?? "Select a traded day to inspect its result."}
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="mini-calendar" className="card-surface flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={!hasPrev}
          aria-label="Previous month"
          onClick={() => hasPrev && setSelected(months[idx + 1]!)}
        >
          <ChevronLeft aria-hidden strokeWidth={1.5} />
        </Button>
        <h2 id="mini-calendar" className="type-card-title text-center">
          {title}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={!hasNext}
          aria-label="Next month"
          onClick={() => hasNext && setSelected(months[idx - 1]!)}
        >
          <ChevronRight aria-hidden strokeWidth={1.5} />
        </Button>
      </div>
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
      {months.length > 1 ? (
        <p className="type-micro text-center text-muted-foreground">Use arrows to browse months, or switch to Table.</p>
      ) : null}
    </section>
  );
}

/** What the calendar needs of a day: every traded day is in it, whatever month the cards show. */
export type CalendarDay = Pick<LiveDay, "key" | "dateLabel" | "figures">;

/** Where the cards' month sits in the whole history. `shown` is null on the page's own newest month. */
export interface MonthLinks {
  /** The month the cards show. */
  readonly month: string | null;
  readonly shown: string | null;
  readonly earlier: string | null;
  readonly earlierHref: Route | null;
  readonly later: string | null;
  readonly laterHref: Route | null;
}

const monthLabel = (month: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

/** The link's words, saying the month is on its way once it is pressed. */
function MonthLinkText({ month, word }: { month: string; word: "earlier" | "later" }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "text-muted-foreground" : undefined}>{pending ? `Opening ${monthLabel(month)}…` : `Show ${word}: ${monthLabel(month)}`}</span>;
}

function MonthLink({ href, month, word, onOpen, className }: { href: Route | null; month: string | null; word: "earlier" | "later"; onOpen: () => void; className?: string }) {
  if (!href || !month) return null;
  return (
    <Link href={href} onNavigate={onOpen} data-month-link={word} className={buttonVariants({ variant: "secondary", className: cn("self-center max-sm:min-h-11 max-sm:w-full pointer-coarse:min-h-11", className) })}>
      <MonthLinkText month={month} word={word} />
    </Link>
  );
}

/** The one hero of the Day and Week views: net over the trades shown (all time, newest 500). */
export function AllTimeHero({
  f,
  capped,
  scope,
  premium = false,
  variant = "s2a",
}: {
  f: PeriodFigures;
  capped: boolean;
  scope?: string;
  premium?: boolean;
  variant?: "s2a" | "s2b";
}) {
  const mode = useMode();
  const n = netOf(f, mode);
  return (
    <section
      aria-labelledby="period-net"
      data-trades-week-hero={premium && variant === "s2a" ? "s2a" : undefined}
      data-trades-day-hero={premium && variant === "s2b" ? "s2b" : undefined}
      className={cn("card-surface flex flex-col p-5", premium ? "gap-2" : "gap-1")}
    >
      <h2 id="period-net" className="type-label text-muted-foreground">
        {mode === "pips" ? (f.grossPips === null ? "Gross pips, ticks or points" : `Gross ${stepsOf(f)}`) : "Net result"} · {scope ?? (capped ? "recent trades" : "all time")}
      </h2>
      <p className={cn("type-kpi-hero tabular-nums", n.tone)}>{n.text}</p>
      {n.why ? <p className="type-label text-muted-foreground">No figure: {n.why}.</p> : null}
      <p className={cn("type-label text-muted-foreground tabular-nums", premium && "border-t border-hairline pt-2.5")}>
        {plural(f.trades, "trade")} · {f.wins} W · {f.breakevens} BE · {f.losses} L{f.withR < f.trades ? ` · ${f.withR} with R` : ""}
      </p>
      {capped ? <p className="type-label text-muted-foreground">Your newest 20,000 trades, whole weeks only.</p> : null}
    </section>
  );
}

export type LiveTradesView = "day" | "week" | "table";

function LiveViewTabsNav({
  view,
  hrefs,
  query,
  premium = false,
}: {
  view: LiveTradesView;
  hrefs: Readonly<Record<LiveTradesView, string>>;
  query: string;
  premium?: boolean;
}) {
  const views: readonly { id: LiveTradesView; label: string }[] = [
    { id: "day", label: "Day" },
    { id: "week", label: "Week" },
    { id: "table", label: "Table" },
  ];
  return (
    <nav
      aria-label="Trades view"
      data-trades-view-switch={premium ? (view === "table" ? "s2c" : view === "day" ? "s2b" : "s2a") : undefined}
      className={cn(
        "inline-flex items-center gap-0.5 self-start rounded-md bg-raised p-0.5",
        premium ? "h-9 border border-hairline max-sm:h-auto max-sm:min-h-11 pointer-coarse:h-auto pointer-coarse:min-h-11" : "h-8",
      )}
    >
      {views.map((v) => {
        const href = (query ? `${hrefs[v.id]}?${query}` : hrefs[v.id]) as Route;
        return (
          <Link
            key={v.id}
            href={href}
            aria-current={v.id === view ? "page" : undefined}
            className={cn(
              "inline-flex items-center justify-center text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
              premium
                ? "h-full min-h-[30px] rounded-[6px] px-3.5 font-medium max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                : "h-7 rounded-sm px-3",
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

function LiveViewTabsWithParams({
  view,
  hrefs,
  premium = false,
}: {
  view: LiveTradesView;
  hrefs: Readonly<Record<LiveTradesView, string>>;
  premium?: boolean;
}) {
  const searchParams = useSearchParams();
  return <LiveViewTabsNav view={view} hrefs={hrefs} query={searchParams.toString()} premium={premium} />;
}

/** Day · Week · Table on the real Trades pages: each view is its own page, preserving active URL filters. */
export function LiveViewTabs({
  view,
  hrefs,
  premium = false,
}: {
  view: LiveTradesView;
  hrefs: Readonly<Record<LiveTradesView, string>>;
  premium?: boolean;
}) {
  return (
    <Suspense fallback={<LiveViewTabsNav view={view} hrefs={hrefs} query="" premium={premium} />}>
      <LiveViewTabsWithParams view={view} hrefs={hrefs} premium={premium} />
    </Suspense>
  );
}

function LiveMiniCalendarWithParams(props: Omit<Parameters<typeof LiveMiniCalendar>[0], "dayQuery">) {
  const searchParams = useSearchParams();
  return <LiveMiniCalendar {...props} dayQuery={searchParams.toString()} />;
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
  premium = false,
  calendarDays,
  months,
}: {
  view: "day" | "week";
  /** Every traded day for the calendar, when `days` holds one month of them. */
  calendarDays?: readonly CalendarDay[];
  /** Set when the cards are one month of a longer history. */
  months?: MonthLinks;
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
  /** Opt-in S2A/S2B premium Trades Week & Day presentation. */
  premium?: boolean;
}) {
  const premiumPeriod = premium && (view === "week" || view === "day");
  const variant: "s2a" | "s2b" = view === "day" ? "s2b" : "s2a";
  const validDayKeys = useMemo(() => new Set(days.map((d) => d.key)), [days]);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ readonly key: string; readonly seq: number } | null>(null);
  const toggleSelectedDay = (key: string) => setSelectedDay((prev) => (prev === key ? null : key));
  const selectDayOnDayView = (key: string) => {
    setSelectedDay(key);
    setFocusRequest((prev) => ({ key, seq: (prev?.seq ?? 0) + 1 }));
  };
  const syncHashSelectedDay = useMemo(() => (key: string) => setSelectedDay(key), []);

  useEffect(() => {
    if (!premiumPeriod || view !== "day") return;
    const onHistoryChange = () => {
      const h = window.location.hash;
      const k = h.startsWith("#day-") && validDayKeys.has(h.slice(5)) ? h.slice(5) : null;
      setSelectedDay(k);
    };
    window.addEventListener("popstate", onHistoryChange);
    window.addEventListener("hashchange", onHistoryChange);
    return () => {
      window.removeEventListener("popstate", onHistoryChange);
      window.removeEventListener("hashchange", onHistoryChange);
    };
  }, [premiumPeriod, view, validDayKeys]);

  // After Show earlier or later, the month's heading takes the focus: the pressed link is off screen or gone.
  const monthHeading = useRef<HTMLHeadingElement>(null);
  const paged = useRef(false);
  const onPage = () => {
    paged.current = true;
  };
  useEffect(() => {
    if (!paged.current) return;
    paged.current = false;
    monthHeading.current?.focus();
  }, [months?.month]);

  // A link to a day another month holds (an old bookmark, typed by hand) opens that month.
  const router = useRouter();
  const inCalendar = calendarDays ?? days;
  useEffect(() => {
    if (view !== "day" || !calendarDays) return;
    const go = () => {
      const key = window.location.hash.startsWith("#day-") ? window.location.hash.slice(5) : null;
      if (!key || validDayKeys.has(key) || !calendarDays.some((d) => d.key === key)) return;
      const q = new URLSearchParams(window.location.search);
      q.set("month", key.slice(0, 7));
      router.replace(`${window.location.pathname}?${q}#day-${key}` as Route);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [view, calendarDays, validDayKeys, router]);

  if (premiumPeriod) {
    return (
      <Mixed.Provider value={total.currency === null}>
        <div
          data-trades-week-layout={view === "week" ? "s2a" : undefined}
          data-trades-day-layout={view === "day" ? "s2b" : undefined}
          className="@container min-w-0"
        >
          {/* Below 900px usable content width (or on coarse pointers so 7×44px calendar targets fit cleanly), the rail reflows above the cards. */}
          <div className="grid grid-cols-1 items-start gap-3 sm:gap-5 @[900px]:pointer-fine:grid-cols-[minmax(0,1fr)_280px]">
            <aside
              data-trades-week-rail={view === "week" ? "s2a" : undefined}
              data-trades-day-rail={view === "day" ? "s2b" : undefined}
              className="grid grid-cols-1 gap-3 sm:gap-5 @[720px]:grid-cols-2 @[900px]:pointer-fine:sticky @[900px]:pointer-fine:top-20 @[900px]:pointer-fine:col-start-2 @[900px]:pointer-fine:row-start-1 @[900px]:pointer-fine:grid-cols-1"
            >
              <AllTimeHero f={total} capped={capped} scope={scope} premium variant={variant} />
              <Suspense
                fallback={
                  <LiveMiniCalendar
                    key={months?.shown}
                    days={inCalendar}
                    shownMonth={months?.shown}
                    dayHref={dayHref}
                    today={today}
                    selectedDay={selectedDay}
                    onSelectDay={view === "day" ? selectDayOnDayView : toggleSelectedDay}
                    premium
                    variant={variant}
                  />
                }
              >
                <LiveMiniCalendarWithParams
                  key={months?.shown}
                  days={inCalendar}
                  shownMonth={months?.shown}
                  dayHref={dayHref}
                  today={today}
                  selectedDay={selectedDay}
                  onSelectDay={view === "day" ? selectDayOnDayView : toggleSelectedDay}
                  premium
                  variant={variant}
                />
              </Suspense>
            </aside>
            <div className="flex min-w-0 flex-col gap-3 sm:gap-5 @[900px]:pointer-fine:col-start-1 @[900px]:pointer-fine:row-start-1">
              {months?.month && (months.earlier || months.later) ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 ref={monthHeading} tabIndex={-1} data-month-heading className="type-section-title scroll-mt-28 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {monthLabel(months.month)}
                  </h2>
                  <MonthLink word="later" href={months.laterHref} month={months.later} onOpen={onPage} />
                </div>
              ) : null}
              {view === "day"
                ? days.map((d, i) => (
                    <LiveDayCard
                      key={d.key}
                      day={d}
                      defaultOpen={i === 0}
                      table={table}
                      insights={insights?.[d.key]}
                      premium
                      focusRequest={focusRequest}
                      onHashSelect={syncHashSelectedDay}
                    />
                  ))
                : weeks.map((w, i) => (
                    <LiveWeekCard
                      key={w.key}
                      week={w}
                      defaultOpen={i === 0}
                      today={today}
                      table={table}
                      premium
                      selectedDay={selectedDay}
                      onSelectDay={toggleSelectedDay}
                    />
                  ))}
              <MonthLink word="earlier" href={months?.earlierHref ?? null} month={months?.earlier ?? null} onOpen={onPage} />
            </div>
          </div>
        </div>
      </Mixed.Provider>
    );
  }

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
