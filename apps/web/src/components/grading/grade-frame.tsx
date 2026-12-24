"use client";

/**
 * The grading frame (3R-iii): the app shell with the rail collapsed, as on the Trade page, and the
 * queue. An open trade carries the queue's bar itself (queue-bar.tsx, grade-panel.tsx); a screen with no
 * trade open gets a plain one here.
 */
import { ArrowLeft } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { nextInQueue } from "@/lib/grading/engine";
import { verdictLabel } from "@/lib/grading/labels";
import { savedJustNow } from "@/lib/grading/moment";
import { cn } from "@/lib/utils";
import { GradePanel } from "./grade-panel";
import { useGradingContext } from "./grading-context";
import { QUEUE_BAR, QueueMenu, QueuePosition } from "./queue-bar";

export function GradeFrame({ current, children }: { current?: string; children: ReactNode }) {
  const { src, shell, homeLabel, live = false } = useGradingContext();
  // A trade outside the queue (`returnPath`): one of a backtest session's, or an older live one. The frame
  // leads back to its session or its own page instead of a queue chip that would open /grade/<id> (not gradable there).
  if (src.returnPath) {
    return (
      <AppShell active={live ? "grade" : "backtest"} variant={shell.variant} now={shell.now} collapsed>
        <div className="flex flex-col gap-5">
          <nav aria-label="Back">
            <Link href={src.returnPath as Route} className="type-label inline-flex items-center gap-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <ArrowLeft aria-hidden strokeWidth={1.5} className="size-3.5" />
              {homeLabel}
            </Link>
          </nav>
          {children}
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell active="grade" variant={shell.variant} now={shell.now} collapsed>
      <div className="flex flex-col gap-5">
        {current ? null : (
          <div className={QUEUE_BAR}>
            <QueuePosition />
            <div className="ml-auto">
              <QueueMenu />
            </div>
          </div>
        )}
        {children}
      </div>
    </AppShell>
  );
}

/** /lab/grade: the next trade still to grade, or the empty queue. */
export function GradeHome() {
  const { useGrading } = useGradingContext();
  const queue = useGrading((s) => s.queue);
  const saved = useGrading((s) => s.saved);
  const next = nextInQueue(queue, saved);
  return <GradeFrame current={next ?? undefined}>{next ? <GradePanel key={next} slug={next} /> : <AllGraded />}</GradeFrame>;
}

/**
 * The empty queue (ux-review L1): calm, with what was done and one next step. Opened directly (as
 * the screen capture does) with nothing graded, it grades the queue as a labelled sample.
 */
export function AllGraded({ sampleIfEmpty = false }: { sampleIfEmpty?: boolean }) {
  const { src, useGrading, homeHref, homeLabel, closeHref, note } = useGradingContext();
  const saved = useGrading((s) => s.saved);
  const sample = useGrading((s) => s.sample);
  const heading = useRef<HTMLHeadingElement>(null);
  // Reached by the last save: the queue-cleared moment, one brass sweep (design refresh Phase 4).
  const [cleared] = useState(() => savedJustNow());
  useEffect(() => {
    if (sampleIfEmpty) useGrading.getState().gradeSample(Date.now());
    // Arriving after the last save: focus lands on what happened.
    heading.current?.focus();
  }, [sampleIfEmpty, useGrading]);
  const entries = Object.entries(saved);
  // Opened by its address with trades still waiting: it says so, instead of "All graded".
  const waiting = useGrading((s) => s.queue).filter((slug) => !saved[slug]).length;
  const next = waiting ? src.basePath : null;
  const title = waiting ? `${waiting} ${waiting === 1 ? "trade" : "trades"} to grade` : "All graded";
  const times = entries.map(([, s]) => s.seconds).filter((x): x is number => x !== null);
  const average = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
  // The day in one line (audit P2-2): model passes over rule-following grades, and A+.
  const ruled = entries.filter(([, s]) => s.verdict === "ok" || s.verdict === "rule-break");
  const within = ruled.filter(([, s]) => s.verdict === "ok").length;
  const aPlus = ruled.filter(([, s]) => s.aPlus).length;
  return (
    <section aria-labelledby="all-graded" className={cn("card-surface relative mx-auto flex w-full max-w-xl flex-col items-center gap-3 overflow-hidden p-8 text-center", cleared && "moment-sweep")}>
      <h1 ref={heading} tabIndex={-1} id="all-graded" className="sr-only">
        {title}
      </h1>
      <EmptyState
        className="py-2"
        title={title}
        description={
          entries.length
            ? `${entries.length} ${entries.length === 1 ? "trade" : "trades"} graded this session${average !== null ? `, ${average} s each on average` : ""}.${sample ? " Sample: graded for this preview." : ""}`
            : waiting
              ? "Nothing graded this session yet."
              : "Nothing is waiting to be graded."
        }
        action={
          next ? (
            <Link href={next as Route} className={buttonVariants()}>
              Grade the next one
            </Link>
          ) : undefined
        }
      />
      {note ? <p className="type-label text-muted-foreground">{note}</p> : null}
      {entries.length ? (
        <ul className="type-label flex w-full flex-col gap-1 text-left">
          {entries.map(([slug, s]) => (
            <li key={slug} className="flex justify-between gap-3 tabular-nums">
              <span>{src.trades[slug]?.dateLabel ?? slug}</span>
              <span className="text-muted-foreground">
                {s.verdict === "rule-break" ? "Rule break" : verdictLabel(s.verdict, s.snapshot?.score)}
                {(s.verdict === "ok" || s.verdict === "rule-break") && s.snapshot ? ` · ${s.snapshot.score.passed}/${s.snapshot.score.total}` : ""}
                {s.seconds !== null ? ` · ${s.seconds} s` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {ruled.length ? (
        // Over this session's grades, as the line above says; Close sums the whole day.
        <p className="type-figure">
          {within} of {ruled.length} passed the model{aPlus ? ` · ${aPlus} A+` : ""}
          {entries.length > ruled.length ? <span className="type-label block text-muted-foreground">{entries.length - ruled.length} discretionary left out</span> : null}
        </p>
      ) : null}
      {closeHref && !waiting ? (
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link href={closeHref as Route} className={buttonVariants()}>
            Close the day
          </Link>
          <Link href={homeHref as Route} className="type-body font-medium underline underline-offset-4">
            {homeLabel}
          </Link>
        </div>
      ) : (
        <Link href={homeHref as Route} className="type-body font-medium underline underline-offset-4">
          {homeLabel}
        </Link>
      )}
    </section>
  );
}
