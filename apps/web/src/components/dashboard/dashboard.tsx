"use client";


import { Check, Circle } from "lucide-react";
import { FIXTURE_SECTIONS } from "@/lab/fixture-review";
import type { Route } from "next";
import Link from "next/link";
import { useMemo } from "react";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { ScoreBar, ScoreRadar } from "@/components/charts/score-radar";
import { BalanceChart, DailyRBars, DrawdownChart, TradeDurationScatter, TradeTimeScatter } from "@/components/charts/series-charts";
import { BowGlyph, MoonPhaseGlyph } from "@/components/glyphs/glyphs";
import { HeatMap } from "@/components/heat-map";
import { MonthCalendar } from "@/components/month-calendar";
import { resultOf } from "@/components/result-badge";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  balanceIn,
  calendarIn,
  cumulativeIn,
  dailyIn,
  drawdownIn,
  durationIn,
  monthStatsIn,
  netIn,
  progressHeatMap,
  recentTrades,
  timeIn,
} from "@/lab/dashboard-data";
import { PROGRESS_RULES, today as todayProgress } from "@/lab/progress-data";
import { amountOf, FIXTURE_SUMMARY, STARTING_BALANCE } from "@/lab/fixtures";
import { ritualMoonPhase, TODAY_STAGES, TODAY_UNGRADED, type TodayStage } from "@/lab/start-my-day-data";

const CURRENT_STEP_HREF: Readonly<Record<TodayStage["id"], Route>> = {
  prepare: "/lab/start-my-day/plan",
  grade: "/lab/grade",
  close: "/lab/start-my-day/review",
};
import { FIXTURE_TODAY, HEALTH_PLACEHOLDER } from "@/lab/system-data";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode, valueIn, MONEY_HIDDEN } from "@/lib/view-mode";
import { DashboardCard } from "./dashboard-card";
import { KpiRow } from "./kpi-row";

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
/** design-direction §6: each completed stage fills the moon a step further (new → full). */

/** Today's status under the header (design-direction §2.2, §6): the bow and the moon, Prepare → Grade → Close. */
export function RitualBanner() {
  const done = TODAY_STAGES.filter((s) => s.state === "done");
  const current = TODAY_STAGES.find((s) => s.state === "current");
  return (
    <div className="card-surface flex flex-wrap items-center justify-between gap-4 px-5 py-3">
      <div className="flex flex-wrap items-center gap-4">
        <BowGlyph size={22} aria-hidden className="text-bronze" />
        <MoonPhaseGlyph
          phase={ritualMoonPhase(done.length, TODAY_STAGES.length)}
          size={22}
          title={`${done.length} of ${TODAY_STAGES.length} done`}
        />
        <p className="type-body font-medium">Today</p>
        <ol className="flex items-center gap-3" aria-label="Today's steps">
          {TODAY_STAGES.map((stage) => (
            <li key={stage.id} className="type-label flex items-center gap-1.5 text-muted-foreground">
              {stage.state === "done" ? (
                <Check aria-hidden strokeWidth={2} className="size-3.5 text-foreground" />
              ) : stage.state === "current" ? (
                <span aria-hidden className="size-2 rounded-full bg-moonlight" />
              ) : (
                <Circle aria-hidden strokeWidth={1.5} className="size-3" />
              )}
              <span className={cn(stage.state !== "todo" && "text-foreground")}>{stage.label}</span>
              {stage.state === "done" && stage.at ? <span className="tabular-nums">{stage.at}</span> : null}
              <span className="sr-only">
                {stage.state === "done" ? "done" : stage.state === "current" ? "in progress" : "to do"}
              </span>
            </li>
          ))}
        </ol>
      </div>
      {/* The button opens the step the day is on. */}
      <Link href={CURRENT_STEP_HREF[current?.id ?? "prepare"]} className={buttonVariants({ variant: "secondary" })}>
        {current?.id === "grade" ? `Grade ${TODAY_UNGRADED === 1 ? "1 trade" : `${TODAY_UNGRADED} trades`}` : current?.id === "close" ? "Close the day" : "Open Today"}
      </Link>
    </div>
  );
}

/** Today's Progress Tracker score: rules met out of rules decided, with the open ones named (Q65). */
function TodayScore() {
  // The same score as the Progress Tracker page (core scoreDay), so the two screens cannot disagree.
  const { met, open, decided: total } = todayProgress().score;
  const titles = new Map(PROGRESS_RULES.map((r) => [r.id, r.title]));
  const detail = todayProgress()
    .checks.map((c) => `${titles.get(c.rule)}: ${c.outcome}${c.late ? " (late)" : ""}`)
    .join(", ");
  return (
    <div className="flex flex-col gap-2">
      <p className="type-label flex items-baseline justify-between text-muted-foreground">
        Today&apos;s score
        <span className="type-card-title tabular-nums text-foreground">
          {met}/{total}
          {open ? <span className="type-label ml-2 font-normal text-muted-foreground">{open} open</span> : null}
        </span>
      </p>
      <div
        role="meter"
        aria-label={`Today's score: ${met} of ${total} decided rules met, ${open} open. ${detail}`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={met}
        className="h-1.5 overflow-hidden rounded-full bg-raised"
      >
        <span className="block h-full rounded-full bg-moonlight" style={{ width: `${total ? (met / total) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

export function DashboardWidgets() {
  const mode = useViewMode((s) => s.mode);
  const unit = useMemo(() => unitFor(mode), [mode]);
  // A balance is a level, so it carries no sign; R and pips show it in dollars.
  const balanceUnit = useMemo(
    () => (mode === "privacy" ? MONEY_HIDDEN : unitFor(mode === "r" || mode === "pips" ? "currency" : mode, { signed: false })),
    [mode],
  );
  const balance = balanceIn(mode);
  const month = monthStatsIn(mode);
  const discipline = FIXTURE_SECTIONS.map((s, i) => ({ label: s.numeral ?? String(s.star), name: s.title, value: FIXTURE_SUMMARY.starPassRatesPct[i]! }));

  return (
    <>
      <section aria-labelledby="kpis">
        <h2 id="kpis" className="sr-only">
          Key figures
        </h2>
        <KpiRow />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Row 2 */}
        <DashboardCard
          id="scores"
          title="Scores"
          definition="Discipline: pass rate of each rubric star over the reviewed trades. Health: the six-axis score from the Health score definition (Phase 5)."
        >
          <Tabs defaultValue="discipline" className="flex flex-col gap-4">
            <TabsList>
              <TabsTrigger value="discipline">Discipline</TabsTrigger>
              <TabsTrigger value="health">Health</TabsTrigger>
            </TabsList>
            <TabsContent value="discipline" className="flex flex-col items-center gap-4">
              <ScoreRadar title="Discipline score" axes={discipline} labelVoice="display" size={220} />
              <div className="flex w-full items-end justify-between gap-6">
                <div className="flex flex-col gap-1">
                  <p className="type-label whitespace-nowrap text-muted-foreground">Discipline score</p>
                  <p className="type-kpi tabular-nums">{FIXTURE_SUMMARY.disciplineScore}</p>
                </div>
                <ScoreBar value={FIXTURE_SUMMARY.disciplineScore} label="Discipline score" />
              </div>
            </TabsContent>
            <TabsContent value="health" className="flex flex-col items-center gap-4">
              <p className="type-micro w-fit rounded-sm bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-2 py-0.5 text-ochre">
                Placeholder shape, not computed
              </p>
              <ScoreRadar title="Health score (placeholder values)" axes={HEALTH_PLACEHOLDER} showValues={false} size={220} />
              <div className="flex w-full items-end justify-between gap-6">
                <div className="flex flex-col gap-1">
                  <p className="type-label text-muted-foreground">Health score</p>
                  <p className="type-kpi text-muted-foreground" aria-label="Not computed">
                    —
                  </p>
                </div>
                <ScoreBar value={null} label="Health score" />
              </div>
            </TabsContent>
          </Tabs>
        </DashboardCard>

        <DashboardCard
          id="progress"
          title="Progress tracker"
          definition="Journaled days this month. The daily rule checks come with the Progress Tracker screen."
          aside={
            <Button variant="ghost" size="sm">
              View more
            </Button>
          }
        >
          <HeatMap cells={progressHeatMap()} weekdaysOnly />
          <TodayScore />
          <div className="mt-auto flex items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="type-label text-muted-foreground">Journaling streak</p>
              <p className="flex items-baseline gap-2">
                <span className="type-milestone tabular-nums">{FIXTURE_SUMMARY.journalingStreakDays}</span>
                <span className="type-label text-muted-foreground">trading days</span>
              </p>
            </div>
            <Button variant="secondary">Daily checklist</Button>
          </div>
        </DashboardCard>

        <DashboardCard id="cumulative" title={`Cumulative ${unit.netName}`} definition="Running total of every live trade's result, trade by trade.">
          <CumulativeRChart data={cumulativeIn(mode)} unit={unit} className="min-h-[300px] flex-1" />
        </DashboardCard>

        {/* Row 3 */}
        <DashboardCard id="daily" title={`Daily ${unit.netName}`} definition={mode === "pips" ? "Each trading day's price move in pips, before costs." : "Each trading day's net result, after costs."}>
          <DailyRBars data={dailyIn(mode)} unit={unit} className="min-h-[260px] flex-1" />
        </DashboardCard>

        <DashboardCard id="recent" title="Trades" definition="The latest closed trades, and any position still open.">
          <Tabs defaultValue="recent" className="flex flex-col gap-3">
            <TabsList>
              <TabsTrigger value="recent">Recent trades</TabsTrigger>
              <TabsTrigger value="open">Open positions</TabsTrigger>
            </TabsList>
            <TabsContent value="recent">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Close</TableHead>
                    <TableHead>Symbol</TableHead>
                    <TableHead className="text-right">{mode === "pips" ? "Gross pips" : "Net"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentTrades(6).map((t) => (
                    <TableRow key={t.openedAt}>
                      <TableCell className="tabular-nums">
                        {t.day} {t.closedAt}
                      </TableCell>
                      <TableCell>{t.pair}</TableCell>
                      <TableCell className={cn("text-right font-medium tabular-nums", TONE[resultOf(t.r)])}>
                        {unit.full(valueIn(amountOf(t), mode, { startingBalance: STARTING_BALANCE }))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>
            <TabsContent value="open">
              <EmptyState title="No open positions" description="Positions appear here while a trade is live." />
            </TabsContent>
          </Tabs>
        </DashboardCard>

        <DashboardCard id="balance" title="Account balance" definition="Balance after each closed trade, against the starting balance (dashed).">
          <ul className="type-label flex gap-4 text-muted-foreground" aria-hidden>
            <li className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full bg-moonlight" /> Balance
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-4 border-t border-dashed border-muted-foreground" /> Starting balance
            </li>
          </ul>
          <BalanceChart data={balance.points} start={balance.start} unit={balanceUnit} className="min-h-[230px] flex-1" />
        </DashboardCard>

        {/* Row 4: calendar over two columns, drawdown and trade time stacked on the right */}
        <DashboardCard
          id="calendar"
          title="Calendar"
          definition="Each day's net result and trade count; the right column totals each week. A note icon marks a journaled day."
          className="xl:col-span-2 xl:row-span-2"
          aside={
            <p className="type-label text-muted-foreground">
              Monthly stats{" "}
              <span className={cn("font-semibold tabular-nums", TONE[resultOf(netIn("r"))])}>{unit.full(month.net)}</span>
              {" · "}
              <span className="tabular-nums">{month.days} days</span>
            </p>
          }
        >
          <MonthCalendar year={2026} month={11} days={calendarIn(mode)} today={FIXTURE_TODAY} unit={unit} />
        </DashboardCard>

        <DashboardCard id="drawdown" title="Drawdown, realised" definition="How far the realised balance sits below its highest point: (peak − current) ÷ peak, after costs.">
          <DrawdownChart data={drawdownIn(mode)} unit={unit} />
        </DashboardCard>

        <DashboardCard id="trade-time" title="Trade time performance" definition="Each trade's result by its open time (UK), in the unit shown.">
          <TradeTimeScatter data={timeIn(mode)} unit={unit} />
        </DashboardCard>

        {/* Row 5 */}
        <DashboardCard id="trade-duration" title="Trade duration performance" definition="Each trade's result by how long it was open, in the unit shown.">
          <TradeDurationScatter data={durationIn(mode)} unit={unit} />
        </DashboardCard>
      </div>
    </>
  );
}
