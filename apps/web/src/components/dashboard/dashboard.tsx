"use client";


import { Check, Circle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { BowGlyph, MoonPhaseGlyph } from "@/components/glyphs/glyphs";
import { HeatMap } from "@/components/heat-map";
import { buttonVariants } from "@/components/ui/button";
import { progressHeatMap } from "@/lab/dashboard-data";
import { LAB_DASHBOARD, LAB_JOURNALED } from "@/lab/dashboard-figures";
import { calendarMonth } from "@/lib/dashboard/figures";
import { PROGRESS_RULES, today as todayProgress } from "@/lab/progress-data";
import { FIXTURE_SUMMARY, STARTING_BALANCE } from "@/lab/fixtures";
import { ritualMoonPhase, TODAY_STAGES, TODAY_UNGRADED, type TodayStage } from "@/lab/start-my-day-data";
import { FIXTURE_TODAY } from "@/lab/system-data";
import { cn } from "@/lib/utils";
import { DashboardGrid } from "./dashboard-grid";
import { KpiRow } from "./kpi-row";

const CURRENT_STEP_HREF: Readonly<Record<TodayStage["id"], Route>> = {
  prepare: "/lab/start-my-day/plan",
  grade: "/lab/grade",
  close: "/lab/start-my-day/review",
};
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
      {/* The button opens the step the day is on: the Dashboard's one primary action (V1.1 P0-3). */}
      <Link href={CURRENT_STEP_HREF[current?.id ?? "prepare"]} className={buttonVariants()}>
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

export function DashboardWidgets({ scoresTab }: { scoresTab?: "discipline" | "health" } = {}) {
  return (
    <>
      <section aria-labelledby="kpis">
        <h2 id="kpis" className="sr-only">
          Key figures
        </h2>
        <KpiRow />
      </section>

      <DashboardGrid
        figures={LAB_DASHBOARD}
        scoresTab={scoresTab}
        startBalance={STARTING_BALANCE}
        zoneLabel="UK"
        openPositions
        calendar={{ month: calendarMonth(LAB_DASHBOARD.daily, 2026, 11, LAB_JOURNALED), today: FIXTURE_TODAY }}
        progressAside={<LabProgressAside />}
        progress={<LabProgress />}
      />
    </>
  );
}

/** The Progress tracker card's header link: the Progress page. */
export function LabProgressAside({ href = "/lab/progress" as Route }: { href?: Route }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      Open Progress
    </Link>
  );
}

/** The Progress tracker card on the fixture month: the heat map, today's score and the journaling streak (§6). */
export function LabProgress({ todayHref = "/lab/start-my-day/plan" as Route }: { todayHref?: Route }) {
  return (
    <>
      <HeatMap cells={progressHeatMap()} weekdaysOnly />
      <TodayScore />
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">Journaling streak</p>
          <p className="flex items-baseline gap-2">
            <span className="type-milestone tabular-nums">{FIXTURE_SUMMARY.journalingStreakDays}</span>
            <span className="type-label text-muted-foreground">trading days</span>
          </p>
        </div>
        <Link href={todayHref} className={buttonVariants({ variant: "secondary" })}>
          Today&apos;s rules
        </Link>
      </div>
    </>
  );
}
