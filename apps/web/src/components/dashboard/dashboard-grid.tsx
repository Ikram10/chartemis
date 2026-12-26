"use client";

import type { ReactNode } from "react";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useMemo, useState } from "react";
import { CumulativeRChart, type CumulativePoint } from "@/components/charts/cumulative-r-chart";
import { ScoreBar, ScoreRadar, SectionBars } from "@/components/charts/score-radar";
import { BalanceChart, DailyRBars, DrawdownChart, type DailyPoint } from "@/components/charts/series-charts";
import { MonthCalendar, type CalendarDay } from "@/components/month-calendar";
import { isSmallSample, LowSamplePill, SMALL_SAMPLE } from "@/components/sample-size";
import { EmptyState } from "@/components/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CalendarMonth, DashAmount, DashboardFigures, HealthAxisView } from "@/lib/dashboard/figures";
import { cn } from "@/lib/utils";
import { grossStepsLabel, MONEY_HIDDEN, unitFor, unitIn, useViewMode, type ViewMode } from "@/lib/view-mode";
import { usePageCurrency } from "@/components/currency-context";
import { usePageSteps } from "@/components/steps-context";
import { ProcessMix, GradeMark } from "@/components/grade-mark";
import { SegmentedControl } from "@/components/segmented-control";
import { DashboardCard } from "./dashboard-card";
import { InfoTip } from "@/components/info-tip";
import { RULE_COST_DEFINITION, RuleCostList, type RuleCostProps } from "./rule-cost-card";
import { pairLabel } from "@/lib/format";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
const MINUS = "−";

/**
 * An amount in the unit of the view mode: R (and privacy) the net R, $ the money, % the money over
 * the base balance (Q30), pips the gross pips. Null when the unit has no figure: R for a trade with
 * no R, money with no single currency (Q93).
 */
export function amountIn(a: DashAmount, mode: ViewMode, startBalance: number | null): number | null {
  switch (mode) {
    case "r":
    case "privacy":
      return a.r;
    case "currency":
      return startBalance === null ? null : a.money;
    case "percent":
      return startBalance === null || startBalance <= 0 ? null : (a.money / startBalance) * 100;
    case "pips":
      return a.pips;
  }
}

/** Short corner labels, so none is clipped at 220px; the full name stays for assistive technology. */
const RADAR_LABEL: Readonly<Record<HealthAxisView["key"], string>> = {
  winRate: "Win rate",
  profitFactor: "PF",
  avgWinLoss: "Avg W/L",
  recoveryFactor: "Recovery",
  maxDrawdown: "Drawdown",
  consistency: "Consistency",
};

const fixed = (v: number, digits: number, suffix = "") => `${v < 0 ? MINUS : ""}${Math.abs(v).toFixed(digits)}${suffix}`;

function healthValue(a: HealthAxisView): string {
  if (a.value === null) return "—";
  if (a.value === Number.POSITIVE_INFINITY) return "No fall";
  switch (a.key) {
    case "winRate":
      return fixed(a.value, 1, "%");
    case "maxDrawdown":
      return fixed(-Math.abs(a.value), 2, "%");
    case "consistency":
      return fixed(a.value, 1);
    default:
      return fixed(a.value, 2);
  }
}

/** The running total, trade by trade, from a zero origin, in the unit shown. */
function cumulativeOf(series: DashboardFigures["series"], mode: ViewMode, startBalance: number | null): CumulativePoint[] {
  const out: CumulativePoint[] = [{ day: "Start", r: 0, value: 0, cumulative: 0 }];
  for (const p of series) {
    // A trade with no R has no point in R (non-negotiable 2: never 0R); in money and pips it counts.
    if ((mode === "r" || mode === "privacy") && p.r === null) continue;
    const v = amountIn(p, mode, startBalance) ?? 0;
    out.push({ day: p.label, r: p.r ?? 0, value: v, cumulative: out.at(-1)!.cumulative + v });
  }
  return out;
}

/** How far the running total sits below its running peak. */
function drawdownOf(cumulative: readonly CumulativePoint[]) {
  const out: { day: string; drawdown: number }[] = [];
  let peak = 0;
  for (const p of cumulative) {
    peak = Math.max(peak, p.cumulative);
    out.push({ day: p.day, drawdown: p.cumulative - peak });
  }
  return out;
}

export interface DashboardGridProps {
  readonly figures: DashboardFigures;
  /** The base balance (sum of the selected accounts'), for % and the balance line; null with mixed currencies. */
  readonly startBalance: number | null;
  /** Rules costing you most this month (V1.1 P1-12, F11): the top three fold into Scores (UI upgrade PR 2); omit to leave it out. */
  readonly ruleCost?: RuleCostProps;
  /** The Progress tracker card's content (the lab and the app read different journals); omit to leave the card out. */
  readonly progress?: ReactNode;
  readonly progressAside?: ReactNode;
  readonly calendar: { readonly month: CalendarMonth; readonly today?: number; readonly nav?: { readonly prev: Route; readonly next: Route; readonly current: Route } };
  /** Links each recent trade to its page: this prefix plus the trade's id (a string, so a server page can pass it). */
  readonly tradeHrefBase?: string;
  /** The lab keeps its Open positions tab; the app hides it until open positions exist (Q123). */
  readonly openPositions?: boolean;
  /** Shown in place of the balance line when there is none (mixed currencies, an unread ledger, filters). */
  readonly balanceNote?: string | null;
  /** A line above the grid (a capped set, fills that couldn't be read). */
  readonly notes?: readonly string[];
  /** The Scores card's first tab (the lab captures Health with `?scores=health`, Rules vs results with `?scores=rules-vs-results`). */
  readonly scoresTab?: "discipline" | "rules-vs-results" | "health";
}

type Curve = "result" | "balance";
const CURVES = [
  { value: "result", label: "Result" },
  { value: "balance", label: "Balance" },
] as const;
const BALANCE_DEFINITION = "Your balance after each closed trade, payouts and resets included, from the balance before the period's first trade (dashed).";

/**
 * Rows 2–5 of the Dashboard (design-direction §2.2, Phase 5B) on one set of figures, shared by the
 * lab (fixture month) and the app (the analytics dataset). Row 1, the KPI row, sits above it.
 */
export function DashboardGrid({ figures: f, startBalance, ruleCost, progress, progressAside, calendar, tradeHrefBase, openPositions = false, scoresTab = "discipline", balanceNote, notes = [] }: DashboardGridProps) {
  const premiumDashboard = usePremiumDashboard();
  const mode = useViewMode((s) => s.mode);
  // One curve card, two readings: with one account the balance is the same path as the cumulative result (Ikram, 25 Dec 2026).
  const [curve, setCurve] = useState<Curve>("result");
  // With no single currency (Q93) the money modes have nothing to add up: amounts read in R.
  // With trades in different price steps (pips and points) the pips view has nothing to add up either (V1.2 P2-a).
  const { step } = usePageSteps();
  const currency = usePageCurrency();
  const noCurrency = startBalance === null || currency === "mixed" || currency === null;
  const shown: ViewMode = ((mode === "currency" || mode === "percent") && noCurrency) || (mode === "pips" && step === null) ? "r" : mode;
  const unit = useMemo(() => unitIn(shown, step, { currency }), [shown, step, currency]);
  const balanceUnit = useMemo(() => (mode === "privacy" ? MONEY_HIDDEN : unitFor(mode === "percent" ? "percent" : "currency", { signed: false, currency })), [mode, currency]);
  const value = (a: DashAmount) => amountIn(a, shown, startBalance);

  const cumulative = useMemo(() => cumulativeOf(f.series, shown, startBalance), [f.series, shown, startBalance]);
  const drawdown = useMemo(
    () => (shown === "percent" && f.drawdownPct ? f.drawdownPct.map((p) => ({ day: p.label, drawdown: p.drawdown })) : drawdownOf(cumulative)),
    [shown, f.drawdownPct, cumulative],
  );

  const daily = f.daily.map((d): DailyPoint => {
    const v = value(d);
    return { day: d.label, r: d.r ?? 0, trades: d.trades, value: v ?? 0, ...(v === null ? { missing: "No trades with R" } : {}), ...(d.result ? { result: d.result } : {}) };
  });

  const balance =
    f.balance && !noCurrency
      ? {
          start: mode === "percent" ? 100 : f.balance.start,
          points: f.balance.points.map((p) => ({ day: p.label, balance: mode === "percent" ? (p.balance / f.balance!.start) * 100 : p.balance })),
        }
      : null;


  const calendarDays: Record<number, CalendarDay> = {};
  for (const [day, d] of Object.entries(calendar.month.days)) {
    const v = value(d);
    // A day whose trades have no R still has money and pips (26 Nov): it shows them, uncoloured.
    calendarDays[Number(day)] = { ...(d.r !== null ? { r: d.r } : {}), ...(d.trades && v !== null ? { value: v } : {}), trades: d.trades, journaled: d.journaled };
  }
  const monthNet = value(calendar.month.net);

  const h = f.health;
  const healthGreyed = isSmallSample(h.withR);
  const d = f.discipline;
  // L7: a Discipline score from a handful of graded trades is greyed with its count, as Health is (D7, 17 Dec 2026).
  const disciplineGreyed = d.score !== null && isSmallSample(d.graded);
  const recentShownMode = shown === "pips" ? grossStepsLabel(step) : "Net";

  const balanceBody = balance ? (
    <>
      <ul className="type-label flex gap-4 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-foreground" /> Balance
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-muted-foreground" /> Opening balance
        </li>
      </ul>
      <BalanceChart
        data={balance.points}
        start={balance.start}
        unit={balanceUnit}
        premium={premiumDashboard}
        className={premiumDashboard ? "min-h-[262px] flex-1" : "min-h-[230px] flex-1"}
      />
    </>
  ) : (
    <p className="type-body text-muted-foreground">
      {balanceNote ?? "Your selected accounts use different currencies, so there's no one balance to draw. Pick accounts in one currency."}
    </p>
  );

  const showsBalance = premiumDashboard && curve === "balance";
  const cumulativeCard = (
    <DashboardCard
      id="cumulative"
      className={premiumDashboard ? "@[760px]:col-span-2 @[760px]:col-start-1 @[760px]:row-start-1" : "xl:col-span-2"}
      title={showsBalance ? "Account balance" : `Cumulative ${unit.netName}`}
      definition={showsBalance ? BALANCE_DEFINITION : "Running total of each trade's result, trade by trade, over the period shown."}
      aside={premiumDashboard ? <SegmentedControl<Curve> size="sm" options={CURVES} value={curve} onValueChange={setCurve} label="Curve shown" /> : undefined}
    >
      {showsBalance ? (
        balanceBody
      ) : (
        <CumulativeRChart
          data={cumulative}
          unit={unit}
          premium={premiumDashboard}
          className={premiumDashboard ? "min-h-[300px] flex-1" : "min-h-[320px] flex-1"}
        />
      )}
    </DashboardCard>
  );

  const scoresCard = (
    <DashboardCard
      id="scores"
      className={
        premiumDashboard
          ? cn(
              progress ? "@[760px]:col-span-1" : "@[760px]:col-span-2",
              "@[760px]:col-start-1 @[760px]:row-start-2 @[1080px]:col-span-1 @[1080px]:col-start-3 @[1080px]:row-start-1",
            )
          : undefined
      }
      title="Scores"
      definition="Discipline: graded sections passed ÷ sections decided over your graded trades (discretionary trades left out). Health: six weighted axes, each scored 0–100 (win rate, profit factor, avg win / avg loss, recovery factor, max drawdown, consistency)."
    >
      <Tabs defaultValue={scoresTab} className="flex flex-col gap-4">
        <TabsList className={premiumDashboard ? "w-full justify-between" : undefined}>
          <TabsTrigger
            value="discipline"
            className={premiumDashboard ? "flex-auto px-2.5 text-xs @[400px]:text-[13px] max-sm:min-h-11 pointer-coarse:min-h-11" : undefined}
          >
            Discipline
          </TabsTrigger>
          <TabsTrigger
            value="rules-vs-results"
            className={premiumDashboard ? "flex-auto whitespace-nowrap px-2.5 text-xs @[400px]:text-[13px] max-sm:min-h-11 pointer-coarse:min-h-11" : undefined}
          >
            Rules vs results
          </TabsTrigger>
          <TabsTrigger
            value="health"
            className={premiumDashboard ? "flex-auto px-2.5 text-xs @[400px]:text-[13px] max-sm:min-h-11 pointer-coarse:min-h-11" : undefined}
          >
            Health
          </TabsTrigger>
        </TabsList>
        <TabsContent value="discipline" className="flex flex-col items-center gap-4">
          {d.axes ? (
            <SectionBars title="Discipline score by section" axes={d.axes} greyed={disciplineGreyed} />
          ) : (
            <p className="type-label self-start text-muted-foreground">
              {d.graded
                ? "Your graded trades use different sections, so there's one score and no breakdown."
                : d.discretionary
                  ? "No rule-following graded trades in this period; discretionary trades are shown apart."
                  : "No graded trades in this period."}
            </p>
          )}
          <div className={cn("flex w-full items-end justify-between", premiumDashboard ? "gap-4" : "gap-6")}>
            <div className="flex flex-col gap-1">
              <p className="type-label whitespace-nowrap text-muted-foreground">Discipline score</p>
              <p className={cn("type-kpi tabular-nums", (d.score === null || disciplineGreyed) && "text-muted-foreground")}>{d.score === null ? "—" : Math.round(d.score)}</p>
              <p className="type-label flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground">
                <span className="whitespace-nowrap">{d.graded === 1 ? "1 graded trade" : `${d.graded} graded trades`}</span>
                {disciplineGreyed ? <LowSamplePill text={`Greyed under ${SMALL_SAMPLE} graded trades: too few to read as a pattern.`} /> : null}
              </p>
            </div>
            <ScoreBar value={d.score === null ? null : Math.round(d.score)} label="Discipline score" greyed={disciplineGreyed} />
          </div>
        </TabsContent>
        <TabsContent value="rules-vs-results" className="flex flex-col gap-4">
          {f.process && (Object.values(f.process.cells).some((c) => c.trades > 0) || f.process.discretionary > 0) ? (
            <ProcessMix cells={f.process.cells} discretionary={f.process.discretionary} />
          ) : (
            <p className="type-label text-muted-foreground">No graded trades with R in this period.</p>
          )}
        </TabsContent>
        <TabsContent value="health" className="flex flex-col items-center gap-4">
          <div className={cn("flex w-full flex-col items-center gap-4", healthGreyed && "[&_svg_text]:fill-muted-foreground [&_svg_tspan]:fill-muted-foreground [&_svg_polygon]:opacity-60 [&_svg_circle]:opacity-60")}>
            <ScoreRadar
              title="Health score by axis"
              size={180}
              axes={h.axes.map((a) => ({ label: RADAR_LABEL[a.key], name: a.score === null ? `${a.label}: no data` : a.label, value: a.score === null ? null : Math.round(a.score) }))}
            />
          </div>
          <dl className="type-label grid w-full grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1">
            <dt className="sr-only">Axis</dt>
            {h.axes.map((a) => (
              <div key={a.key} className="contents">
                <dt className="text-muted-foreground">
                  {a.label} <span className="type-micro">({a.weight}%)</span>
                </dt>
                <dd className="text-right tabular-nums">{healthValue(a)}</dd>
                <dd className={cn("text-right tabular-nums", (a.score === null || healthGreyed) && "text-muted-foreground")}>{a.score === null ? "left out" : Math.round(a.score)}</dd>
              </div>
            ))}
          </dl>
          <div className={cn("flex w-full items-end justify-between", premiumDashboard ? "gap-4" : "gap-6")}>
            <div className="flex flex-col gap-1">
              <p className="type-label whitespace-nowrap text-muted-foreground">Health score</p>
              <p className={cn("type-kpi tabular-nums", (h.score === null || healthGreyed) && "text-muted-foreground")}>{h.score === null ? "—" : Math.round(h.score)}</p>
              <p className="type-label flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground">
                <span className="whitespace-nowrap">{h.withR === 1 ? "1 trade with R" : `${h.withR} trades with R`}</span>
                {healthGreyed ? <LowSamplePill text={`Greyed under ${SMALL_SAMPLE} trades with R: too few to read as a pattern.`} /> : null}
              </p>
            </div>
            <ScoreBar value={h.score === null ? null : Math.round(h.score)} label="Health score" greyed={healthGreyed} />
          </div>
        </TabsContent>
      </Tabs>
      {/* Audit P2-8: with fewer than three costly rules, they sit here instead of a half-empty card. */}
      {ruleCost && ruleCost.rules.length ? (
        <section aria-labelledby="rule-cost-fold" className="flex w-full flex-col gap-1.5 border-t border-border pt-3 pointer-coarse:gap-5">
          <p id="rule-cost-fold" className="type-label flex items-center gap-1.5 text-muted-foreground">
            Rules costing you most · {ruleCost.period}
            <InfoTip label="About rule cost" text={RULE_COST_DEFINITION} />
          </p>
          <RuleCostList {...ruleCost} rules={ruleCost.rules.slice(0, 3)} compact />
        </section>
      ) : null}
    </DashboardCard>
  );

  const calendarCard = (
    <DashboardCard
      id="calendar"
      className={
        premiumDashboard
          ? "max-sm:px-2.5 @[760px]:col-span-2 @[760px]:col-start-1 @[760px]:row-start-4 @[1080px]:col-span-2 @[1080px]:col-start-1 @[1080px]:row-start-3 @[1600px]:col-span-1 @[1600px]:col-start-4 @[1600px]:row-start-1"
          : undefined
      }
      title="Calendar"
      definition="Each day's net result and trade count; the right column totals each week. A note icon marks a journaled day."
      aside={
        <p className="type-label text-muted-foreground">
          Month{" "}
          <span className={cn("font-semibold tabular-nums", monthNet === null ? "" : monthNet > 0 ? TONE.win : monthNet < 0 ? TONE.loss : "")}>{monthNet === null ? "—" : unit.full(monthNet)}</span>
          {" · "}
          <span className="tabular-nums">{calendar.month.tradingDays} days</span>
          {calendar.month.dayWinPct !== null ? (
            <>
              {" · "}
              <span className="tabular-nums">{Math.round(calendar.month.dayWinPct)}% day win</span>
            </>
          ) : null}
        </p>
      }
    >
      <MonthCalendar
        compact={!premiumDashboard}
        responsive={premiumDashboard}
        className="flex-1"
        year={calendar.month.year}
        month={calendar.month.month}
        days={calendarDays}
        today={calendar.today}
        unit={unit}
        nav={calendar.nav}
        isCurrentMonth={calendar.today !== undefined}
      />
    </DashboardCard>
  );

  const dailyCard = (
    <DashboardCard
      id="daily"
      className={
        premiumDashboard
          ? cn(
              "@[760px]:col-span-1 @[760px]:col-start-1 @[760px]:row-start-3 @[1080px]:col-start-1 @[1080px]:row-start-2",
              progress ? "@[1080px]:col-span-1" : "@[1080px]:col-span-2",
            )
          : progress
            ? undefined
            : "xl:col-span-2"
      }
      title={`Daily ${unit.netName}`}
      definition={shown === "pips" ? `Each trading day's price move in ${step ?? "pip"}s, before costs.` : "Each trading day's net result, after costs."}
    >
      <DailyRBars data={daily} unit={unit} premium={premiumDashboard} className={premiumDashboard ? "min-h-[240px] flex-1" : "min-h-[260px] flex-1"} />
    </DashboardCard>
  );

  const progressCard = progress ? (
    <DashboardCard
      id="progress"
      className={
        premiumDashboard
          ? "@[760px]:col-span-1 @[760px]:col-start-2 @[760px]:row-start-2 @[1080px]:col-span-1 @[1080px]:col-start-2 @[1080px]:row-start-2"
          : undefined
      }
      title="Progress tracker"
      definition="Each weekday's Progress Tracker score: rules met ÷ rules decided."
      aside={progressAside}
    >
      {progress}
    </DashboardCard>
  ) : null;

  const recentTable = (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className={premiumDashboard ? "px-1.5 first:pl-0" : undefined}>Close</TableHead>
          <TableHead className={premiumDashboard ? "px-1.5" : undefined}>Symbol</TableHead>
          <TableHead className={premiumDashboard ? "px-1.5" : undefined}>Grade</TableHead>
          <TableHead className={cn("text-right", premiumDashboard && "px-1.5 last:pr-0")}>{recentShownMode}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {f.recent.map((t, i) => {
          const v = value(t);
          return (
            // Six rows: the card sits beside Drawdown and Balance.
            <TableRow key={t.id} className={i >= 6 ? "hidden" : undefined}>
              <TableCell className={cn("tabular-nums", premiumDashboard && "px-1.5 text-xs first:pl-0")}>{t.closed}</TableCell>
              <TableCell className={premiumDashboard ? "whitespace-nowrap px-1.5 text-xs" : undefined}>
                {tradeHrefBase ? (
                  <Link
                    href={`${tradeHrefBase}${t.id}` as Route}
                    className={cn(
                      "underline decoration-border underline-offset-4 hover:decoration-current",
                      premiumDashboard && "inline-flex items-center max-sm:min-h-11 pointer-coarse:min-h-11",
                    )}
                  >
                    {pairLabel(t.symbol)}
                  </Link>
                ) : (
                  pairLabel(t.symbol)
                )}
              </TableCell>
              <TableCell className={premiumDashboard ? "whitespace-nowrap px-1.5" : undefined}>
                {t.graded ? (
                  <GradeMark letter={t.letter} score={t.score} discretionary={t.discretionary} size="sm" align />
                ) : (
                  <span className="type-label text-muted-foreground">
                    —<span className="sr-only"> Not graded</span>
                  </span>
                )}
              </TableCell>
              <TableCell className={cn("text-right font-medium tabular-nums", premiumDashboard && "whitespace-nowrap px-1.5 text-xs last:pr-0", t.result && v !== null ? TONE[t.result] : "text-muted-foreground")}>
                {v === null ? "—" : unit.full(v)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );

  const recentCard = (
    <DashboardCard
      id="recent"
      className={
        premiumDashboard
          ? "@[760px]:col-span-1 @[760px]:col-start-2 @[760px]:row-start-3 @[1080px]:col-span-1 @[1080px]:col-start-3 @[1080px]:row-start-2"
          : undefined
      }
      title={openPositions ? "Trades" : "Recent trades"}
      definition={openPositions ? "The latest closed trades, and any position still open." : "Your latest closed trades in the period shown."}
    >
      {openPositions ? (
        <Tabs defaultValue="recent" className="flex flex-col gap-3">
          <TabsList>
            <TabsTrigger value="recent">Recent trades</TabsTrigger>
            <TabsTrigger value="open">Open positions</TabsTrigger>
          </TabsList>
          <TabsContent value="recent">{recentTable}</TabsContent>
          <TabsContent value="open">
            <EmptyState title="No open positions" description="Positions appear here while a trade is live." />
          </TabsContent>
        </Tabs>
      ) : (
        recentTable
      )}
    </DashboardCard>
  );

  const drawdownCard = (
    <DashboardCard
      id="drawdown"
      className={
        premiumDashboard
          ? "@[760px]:col-span-2 @[760px]:col-start-1 @[760px]:row-start-5 @[1080px]:col-span-1 @[1080px]:col-start-3 @[1080px]:row-start-3 @[1600px]:col-span-1 @[1600px]:col-start-4 @[1600px]:row-start-2"
          : "3xl:col-span-2"
      }
      title="Drawdown, realised"
      definition="The chart: how far your result sits below its highest point at each trade's close, after costs. Max: the deepest realised fall measured fill by fill (half the commission at entry, each exit as it closes), as (peak − current) ÷ peak balance. Payouts lower the peak too, so they never read as a fall."
      aside={
        <div className="flex flex-wrap items-center gap-2">
          {drawdown.length ? (
            (() => {
              const latest = drawdown[drawdown.length - 1]!.drawdown;
              const atPeak = Math.abs(latest) < 1e-6;
              return (
                <span
                  className={cn(
                    "type-micro inline-flex items-center rounded-full border px-2 py-0.5 tabular-nums",
                    atPeak ? "border-border bg-raised text-foreground" : "border-terracotta/40 bg-terracotta/10 text-terracotta",
                  )}
                >
                  {atPeak ? "At peak" : `In drawdown · ${unit.full(latest)}`}
                </span>
              );
            })()
          ) : null}
          {f.maxDrawdown ? (
            <p className="type-label text-muted-foreground">
              Max <span className="tabular-nums text-foreground">{fixed(f.maxDrawdown.pct, 2, "%")}</span> · {f.maxDrawdown.from} → {f.maxDrawdown.trough}
            </p>
          ) : null}
        </div>
      }
    >
      <DrawdownChart data={drawdown} unit={unit} premium={premiumDashboard} />
    </DashboardCard>
  );

  // The older lab layout keeps its own balance card.
  const balanceCard = (
    <DashboardCard
      id="balance"
      className="3xl:col-span-2"
      title="Account balance"
      definition={BALANCE_DEFINITION}
    >
      {balanceBody}
    </DashboardCard>
  );

  return (
    <div data-dashboard-grid className={cn("flex flex-col gap-3", premiumDashboard && "@container")}>
      {notes.map((n) => (
        <p key={n} className="type-label text-muted-foreground" role="status">
          {n}
        </p>
      ))}
      {premiumDashboard ? (
        <div
          data-grid-layout="v4b"
          className="grid grid-cols-1 gap-3 @[760px]:grid-cols-2 @[760px]:gap-5 @[1080px]:grid-cols-3 @[1600px]:grid-cols-4"
          data-testid="dashboard-grid"
        >
          {cumulativeCard}
          {scoresCard}
          {dailyCard}
          {progressCard}
          {recentCard}
          {calendarCard}
          {drawdownCard}
        </div>
      ) : (
        <div className="grid grid-flow-row-dense grid-cols-1 gap-6 xl:grid-cols-3 3xl:grid-cols-4" data-testid="dashboard-grid">
          {cumulativeCard}
          {scoresCard}
          {calendarCard}
          {dailyCard}
          {progressCard}
          {recentCard}
          {drawdownCard}
          {balanceCard}
        </div>
      )}
    </div>
  );
}
