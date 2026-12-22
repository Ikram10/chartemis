"use client";

import { AlertTriangle, ArrowRight, CalendarClock, Check, Circle, Eye } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { RuleMarks } from "@/components/review/rule-marks";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NewsLine } from "@/lib/calendar/events";
import type { KnownBuffer } from "@/lib/today/today";
import { BannerRoom } from "./banner-room";

export interface BannerRuleToWatch {
  readonly text: string;
  readonly model: string;
  readonly line: string;
  readonly marks?: readonly ("met" | "missed")[];
  readonly href: string;
}

export interface BannerNextNews {
  readonly times: string;
  readonly name: string;
  readonly text: string;
  readonly tone: NewsLine["tone"];
  readonly href: string;
}


/**
 * The Dashboard's Today banner (4D-i, design-direction §2.2): where you are in Prepare → Grade →
 * Close, and the way into Today (your past days' scores are on Progress). Plain words; the moon is the one mythos cue.
 */
export function TodayBanner({
  label = "Today",
  prepared,
  graded,
  closed,
  ungraded,
  href,
  gradeHref,
  closeHref = `${href}/close`,
  stop = [],
  lastImport = null,
  room = null,
  review = null,
  session = null,
  limitsHref = null,
  watch = null,
  nextNews = null,
}: {
  /** The landmark's name; a page with two banners (the lab) names each. */
  label?: string;
  prepared: boolean;
  graded: boolean;
  closed: boolean;
  ungraded: number;
  href: string;
  gradeHref: string;
  /** Today's Close step. */
  closeHref?: string;
  /** Why to stop trading today (V1.1 P1-12, F8): a warning, never a block. Empty = carry on. */
  stop?: readonly string[];
  /** "Last import 3 days ago" (F9), linking to Import; null when recent or never. */
  lastImport?: { readonly text: string; readonly href: string } | null;
  /** The Today card's hero, the least room left today (audit P0-3), with the account named when there are several; null hides it. */
  room?: { readonly buffer: KnownBuffer; readonly account: string | null; readonly timeZone?: string; readonly nowMs?: number } | null;
  /** From Friday, while this week has no review yet (audit P1-2): a link to it; null hides it. */
  review?: { readonly href: string } | null;
  /** The next session to open, and any your news rules block today (UI upgrade PR 2: the Today strip). */
  session?: { readonly next: string | null; readonly blocked: string | null } | null;
  /** Every limit, on Today (the Today card left the Dashboard once trades exist, UI upgrade PR 2). */
  limitsHref?: string | null;
  /** Rule to watch from last week's review (P1-2), surfaced on the Dashboard banner once TodayCard moves to Today. */
  watch?: BannerRuleToWatch | null;
  /** Next upcoming news release today under your news rules (P1-2), linking to Today's calendar. */
  nextNews?: BannerNextNews | null;
}) {
  const premiumDashboard = usePremiumDashboard();
  const steps = [
    { label: "Prepare", done: prepared },
    { label: ungraded > 0 ? `Grade · ${ungraded} to grade` : "Grade", done: graded },
    { label: "Close", done: closed },
  ];
  const done = steps.filter((s) => s.done).length;
  // P1-2: once prepared with 0 ungraded trades (including 0-trade days), advance the active indicator
  // directly to Close so the stepper matches the "Close the day" CTA.
  const current = !prepared ? 0 : ungraded > 0 ? 1 : !closed ? 2 : -1;

  if (premiumDashboard) {
    const hasSecondary = Boolean(stop.length || session?.blocked || review || lastImport);
    const touchLink = "max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11";
    return (
      <div className="@container">
        <section
          aria-label={label}
          data-today-strip="v4a"
          className="card-surface flex flex-col gap-2 px-4 py-3 @[560px]:px-[18px] @[560px]:py-2.5 @[1080px]:min-h-[64px] @[1080px]:justify-center"
        >
          <div
            data-today-primary-row
            className="grid grid-cols-1 gap-2 @[560px]:grid-cols-[minmax(0,1fr)_auto] @[560px]:items-center @[560px]:gap-x-4 @[560px]:gap-y-2 @[1080px]:flex @[1080px]:flex-nowrap @[1080px]:items-center @[1080px]:justify-between @[1080px]:gap-x-4 @[1080px]:gap-y-2"
          >
            <div className="flex items-center gap-3">
              <Link
                href={href as Route}
                data-today-action="today"
                className={cn(
                  "type-body inline-flex items-center rounded-sm font-semibold text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                  touchLink,
                )}
              >
                Today
              </Link>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 @[560px]:col-span-full @[560px]:row-start-2">
              {closed ? (
                <p className="type-label text-muted-foreground">Day closed</p>
              ) : room ? (
                <div role="group" aria-label="Room left today" className="flex flex-wrap items-baseline gap-x-2">
                  <BannerRoom compact room={room.buffer} account={room.account} timeZone={room.timeZone} nowMs={room.nowMs} />
                </div>
              ) : (
                <p className="type-label flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
                  <span>Risk remaining</span>
                  {limitsHref ? (
                    <Link
                      href={limitsHref as Route}
                      data-today-action="limits"
                      className={cn(
                        "inline-flex items-center rounded-sm font-medium text-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                        touchLink,
                      )}
                    >
                      Unavailable · view limits
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground">Unavailable</span>
                  )}
                </p>
              )}
              {!closed && nextNews ? (
                <Link
                  href={nextNews.href as Route}
                  data-today-action="next-event"
                  className={cn(
                    "type-label inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-sm tabular-nums outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                    touchLink,
                  )}
                >
                  <CalendarClock aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">Next event</span>
                  <span className="font-medium text-foreground">
                    {nextNews.times} {nextNews.name}
                  </span>
                  {nextNews.text ? (
                    <span className={nextNews.tone === "rule" ? "text-warn" : nextNews.tone === "warning" ? "text-moonlight" : "text-muted-foreground"}>
                      · {nextNews.text}
                    </span>
                  ) : null}
                </Link>
              ) : !closed && session?.next ? (
                <p className="type-label tabular-nums text-muted-foreground">
                  Next session <span className="font-medium text-foreground">{session.next}</span>
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center @[560px]:col-start-2 @[560px]:row-start-1 @[1080px]:ml-auto">
              {done === 3 ? (
                <Link
                  href={href as Route}
                  data-today-action="view-today"
                  className={cn(
                    "type-label inline-flex items-center gap-1 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    touchLink,
                  )}
                >
                  View today <ArrowRight aria-hidden strokeWidth={1.5} className="size-3.5" />
                </Link>
              ) : !prepared ? (
                <Link href={href as Route} data-today-action="primary-cta" className={buttonVariants()}>
                  Start today
                </Link>
              ) : ungraded > 0 ? (
                <Link href={gradeHref as Route} data-today-action="primary-cta" className={buttonVariants()}>
                  Grade {ungraded} today
                </Link>
              ) : (
                <Link href={closeHref as Route} data-today-action="primary-cta" className={buttonVariants()}>
                  Close the day
                </Link>
              )}
            </div>
          </div>
          {hasSecondary ? (
            <div data-today-secondary-row className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline pt-2">
              {session?.blocked ? <p className="type-label text-warn">{session.blocked}</p> : null}
              {stop.length ? (
                <p role="status" className="type-label flex items-start gap-1.5 text-warn">
                  <AlertTriangle aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    <span className="font-medium">Consider stopping for today.</span> {stop.join(" ")}
                  </span>
                </p>
              ) : null}
              {review ? (
                <Link
                  href={review.href as Route}
                  data-today-action="review"
                  className={cn(
                    "type-label inline-flex items-center gap-1 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    touchLink,
                  )}
                >
                  Review this week <ArrowRight aria-hidden strokeWidth={1.5} className="size-3.5" />
                </Link>
              ) : null}
              {lastImport ? (
                <Link
                  href={lastImport.href as Route}
                  data-today-action="last-import"
                  className={cn(
                    "type-label ml-auto inline-flex items-center rounded-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                    touchLink,
                  )}
                >
                  {lastImport.text} · Import
                </Link>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    );
  }
  return (
    <section aria-label={label} className="card-surface flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
      <div className="flex items-center gap-3">
        <p className="type-body font-medium">Today</p>
      </div>
      <ol className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Today's steps">
        {steps.map((s, i) => (
          <li key={s.label} aria-current={i === current ? "step" : undefined} className={cn("type-label flex items-center gap-1.5", s.done || i === current ? "text-foreground" : "text-muted-foreground")}>
            {s.done ? <Check aria-hidden strokeWidth={2} className="size-3.5" /> : i === current ? <span aria-hidden className="size-2 rounded-full bg-moonlight" /> : <Circle aria-hidden strokeWidth={1.5} className="size-3" />}
            {/* Plain text: the banner's one button already opens grading (ui-reviewer: one way in). */}
            {s.label}
            <span className="sr-only">{s.done ? ", done" : i === current ? ", now" : ", to do"}</span>
          </li>
        ))}
      </ol>
      {room ? (
        <div role="group" aria-label="Room left today" className="flex flex-wrap items-baseline gap-x-2">
          <BannerRoom room={room.buffer} account={room.account} timeZone={room.timeZone} nowMs={room.nowMs} />
          {limitsHref ? (
            <Link href={limitsHref as Route} className="type-label rounded-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              All limits
            </Link>
          ) : null}
        </div>
      ) : null}
      {/* The step the day is on, in the lab's words: the Dashboard's one primary action (V1.1 P0-3).
          Prepared with nothing to grade (graded, or a no-trade day, 3R-iv), Close is next. */}
      {done === 3 ? (
        <Link href={href as Route} className="type-label ml-auto inline-flex items-center gap-1 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          View today <ArrowRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        </Link>
      ) : (
        <Link href={(!prepared ? href : ungraded > 0 ? gradeHref : closeHref) as Route} className={cn(buttonVariants(), "ml-auto")}>
          {!prepared ? "Start today" : ungraded > 0 ? `Grade ${ungraded === 1 ? "1 trade" : `${ungraded} trades`}` : "Close the day"}
        </Link>
      )}
      {/* The session, rule to watch and next news sit on the second row, so the step's button keeps its place on the first. */}
      {stop.length || lastImport || review || session?.blocked || session?.next || watch || nextNews ? (
        <div className="flex basis-full flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-border pt-2">
          {session?.blocked ? <p className="type-label text-warn">{session.blocked}</p> : null}
          {session?.next ? <p className="type-label tabular-nums text-muted-foreground">{session.next}</p> : null}
          {nextNews ? (
            <Link
              href={nextNews.href as Route}
              className="type-label inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-sm tabular-nums outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <CalendarClock aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="text-muted-foreground">Next news</span>
              <span className="font-medium text-foreground">
                {nextNews.times} {nextNews.name}
              </span>
              {nextNews.text ? (
                <span className={nextNews.tone === "rule" ? "text-warn" : nextNews.tone === "warning" ? "text-moonlight" : "text-muted-foreground"}>
                  · {nextNews.text}
                </span>
              ) : null}
            </Link>
          ) : null}
          {watch ? (
            <div className="type-label inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Link
                href={watch.href as Route}
                className="inline-flex items-center gap-1.5 rounded-sm font-medium text-foreground underline decoration-border underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Eye aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-muted-foreground" />
                <span>Rule to watch: {watch.text}</span>
              </Link>
              {watch.marks?.length ? <RuleMarks marks={watch.marks} /> : null}
            </div>
          ) : null}
          {stop.length ? (
            <p role="status" className="type-label flex items-start gap-1.5 text-warn">
              <AlertTriangle aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0" />
              <span>
                <span className="font-medium">Consider stopping for today.</span> {stop.join(" ")}
              </span>
            </p>
          ) : null}
          {review ? (
            <Link href={review.href as Route} className="type-label inline-flex items-center gap-1 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Review this week <ArrowRight aria-hidden strokeWidth={1.5} className="size-3.5" />
            </Link>
          ) : null}
          {lastImport ? (
            <Link href={lastImport.href as Route} className="type-label ml-auto text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              {lastImport.text} · Import
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
