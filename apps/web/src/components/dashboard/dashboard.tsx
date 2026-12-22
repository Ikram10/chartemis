"use client";


import { Check, Circle } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { usePageCurrency } from "@/components/currency-context";
import { buttonVariants } from "@/components/ui/button";
import { LAB_DASHBOARD, LAB_JOURNALED } from "@/lab/dashboard-figures";
import { calendarMonth } from "@/lib/dashboard/figures";
import { STARTING_BALANCE } from "@/lab/fixtures";
import { TODAY_STAGES, TODAY_UNGRADED, type TodayStage } from "@/lab/start-my-day-data";
import { FIXTURE_TODAY } from "@/lab/system-data";
import { cn } from "@/lib/utils";
import { progressHeatMap } from "@/lab/dashboard-data";
import { PROGRESS_DAYS, today as todayProgress } from "@/lab/progress-data";
import { scoreTrend } from "@/lib/progress/view";
import { DashboardGrid } from "./dashboard-grid";
import { ProgressAside, ProgressCardBody } from "./progress-card";
import { KpiRow } from "./kpi-row";

const CURRENT_STEP_HREF: Readonly<Record<TodayStage["id"], Route>> = {
  prepare: "/lab/start-my-day/plan",
  grade: "/lab/grade",
  close: "/lab/start-my-day/review",
};
/** design-direction §6: each completed stage fills the moon a step further (new → full). */

/** Today's status under the header (design-direction §2.2, §6): the bow and the moon, Prepare → Grade → Close. */
export function RitualBanner() {
  const current = TODAY_STAGES.find((s) => s.state === "current");
  return (
    <div className="card-surface flex flex-wrap items-center justify-between gap-4 px-5 py-3">
      <div className="flex flex-wrap items-center gap-4">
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

export function DashboardWidgets({ scoresTab }: { scoresTab?: "discipline" | "rules-vs-results" | "health" } = {}) {
  const currency = usePageCurrency();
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
        openPositions
        balanceNote={
          currency === null
            ? "Sample figures are in USD, so there's no balance to draw for this currency. Pick the USD account to see money figures."
            : undefined
        }
        calendar={{ month: calendarMonth(LAB_DASHBOARD.daily, 2026, 11, LAB_JOURNALED), today: FIXTURE_TODAY }}
        progress={<LabProgress />}
        progressAside={<ProgressAside href="/lab/progress" />}
      />
    </>
  );
}

/** The Progress tracker card on the fixture month: the heat map and today's score (the streak is in the top bar). */
export function LabProgress({ todayHref = "/lab/start-my-day/plan" as Route }: { todayHref?: Route }) {
  return <ProgressCardBody cells={progressHeatMap()} today={todayProgress().score} todayHref={todayHref} norm={scoreTrend(PROGRESS_DAYS, todayProgress()).average} />;
}
