"use client";

/**
 * The grading frame (3R-iii): the app shell with the rail collapsed, as on the Trade page, and the
 * queue: what is left to grade, what is done this session, and Practice. From 1280px the queue is a
 * left rail beside the panel (Ikram, 7 Dec 2026); below it, a row of chips above the panel.
 */
import { isBreakeven } from "@chartemis/core";
import { ArrowLeft, Check } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatR, pairLabel } from "@/lib/format";
import { nextInQueue, stopNeeded } from "@/lib/grading/engine";
import { verdictLabel } from "@/lib/grading/labels";
import { savedJustNow } from "@/lib/grading/moment";
import { cn } from "@/lib/utils";
import { GradePanel } from "./grade-panel";
import { useGradingContext } from "./grading-context";

export function GradeFrame({ current, children }: { current?: string; children: ReactNode }) {
  const router = useRouter();
  const { src, useGrading, shell, homeLabel, live = false, allowHideResults = false } = useGradingContext();
  const GRADE_PATH = src.basePath;
  const queue = useGrading((s) => s.queue);
  const saved = useGrading((s) => s.saved);
  const practice = useGrading((s) => s.practice);
  const drafts = useGrading((s) => s.drafts);
  const storeHideResults = useGrading((s) => s.hideResults);
  const hideResults = allowHideResults && storeHideResults;
  const revealed = useGrading((s) => s.revealed);
  const left = queue.filter((s) => !(s in saved)).length;
  const list = useRef<HTMLOListElement>(null);
  // The live queue scrolls (sideways as a row, down as a rail; up to 50 trades): keep the trade open in view.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);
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
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[14.5rem_minmax(0,1fr)] xl:items-start">
        <nav
          aria-label="Trades to grade"
          className="flex flex-col gap-2 xl:sticky xl:top-[calc(var(--sticky-top,0px)+1rem)] xl:max-h-[calc(100dvh-var(--sticky-top,0px)-2rem)] xl:items-stretch xl:gap-3"
        >
          <div className="flex w-full flex-wrap items-center justify-between gap-2 xl:contents">
            <span className="type-label shrink-0 text-muted-foreground tabular-nums">
              {left ? (src.queueTotal && src.queueTotal > queue.length ? `${left} of ${src.queueTotal - (queue.length - left)} to grade` : `${left} to grade`) : "All graded"}
            </span>
            {!src.practiceQueue ? null : practice ? (
              <span className="type-label text-muted-foreground xl:order-last">Practice: the month&apos;s reviewed trades, ungraded. Nothing is saved.</span>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="max-sm:min-h-10 xl:order-last"
                onClick={() => {
                  if (Object.keys(saved).length && !window.confirm("Practice starts a new set and clears this session's grades. Go on?")) return;
                  useGrading.getState().startPractice();
                  router.push(`${GRADE_PATH}/${src.practiceQueue![0]}` as Route);
                }}
              >
                Practice on the month
              </Button>
            )}
          </div>
          <ol
            ref={list}
            className="flex w-full min-w-0 snap-x flex-nowrap gap-1.5 overflow-x-auto overscroll-x-contain pb-1 xl:min-h-0 xl:flex-1 xl:flex-col xl:gap-0.5 xl:overflow-x-visible xl:overflow-y-auto xl:pb-0"
          >
            {queue.map((slug) => {
              const t = src.trades[slug];
              if (!t) return null;
              const done = saved[slug];
              const stop = !done && stopNeeded(t, drafts[slug]);
              const itemHidden = hideResults && !done && !revealed[slug];
              const r = done?.snapshot?.r ?? (t.rResult.kind === "ok" ? t.rResult.r : null);
              const rTone =
                r === null
                  ? "text-muted-foreground"
                  : isBreakeven(r, t.breakevenR)
                    ? "text-muted-foreground"
                    : r > 0
                      ? "text-laurel"
                      : "text-terracotta";
              const pair = pairLabel(t.pair);
              // HH:MM only: a chip is a pointer to the trade, not its record (premium plan N1, 17 Dec 2026).
              const when = `${t.dateLabel}${t.openTime ? ` · ${t.openTime.slice(0, 5)}` : ""}`;
              return (
                <li key={slug} className="relative shrink-0 snap-start max-sm:max-w-[80%] xl:shrink">
                  <Link
                    href={`${GRADE_PATH}/${slug}` as Route}
                    aria-current={slug === current ? "page" : undefined}
                    className={cn(
                      "type-label flex h-auto min-h-8 flex-col items-stretch gap-0.5 rounded-sm px-2.5 py-1.5 tabular-nums transition-colors duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:min-h-10 max-sm:px-3",
                      "xl:w-full xl:py-2",
                      slug === current ? "chip-on" : "chip-off",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1 font-medium">
                        {done ? <Check aria-hidden strokeWidth={2} className={cn("size-3 shrink-0", savedJustNow(slug) && "tick-in")} /> : null}
                        <span className="truncate">{pair}</span>
                        <span className="font-normal text-muted-foreground">· {t.direction}</span>
                      </span>
                      {stop ? (
                        <span className="shrink-0 text-warn">
                          Stop<span className="max-sm:sr-only"> needed</span>
                        </span>
                      ) : itemHidden ? null : r !== null ? (
                        <span className={cn("shrink-0 font-medium", rTone)}>{formatR(r)}</span>
                      ) : (
                        <span className="shrink-0 text-muted-foreground">—</span>
                      )}
                    </span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {when}
                      {done?.seconds != null ? ` · ${done.seconds} s` : ""}
                    </span>
                    <span className="sr-only">{done ? ", graded" : ", to grade"}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="min-w-0">{children}</div>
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
