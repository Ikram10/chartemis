"use client";

/**
 * The grading queue as a bar over the trade (Ikram, 24 Dec 2026; replaces the left rail of 7 Dec): previous and
 * next, where you are, and "All trades", a list with one line per trade. The open trade's own title sits in the
 * bar (grade-panel.tsx), so the trade is named once.
 */
import { Check, ChevronDown, ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import Link from "@/components/ui/link";
import { formatR, pairLabel } from "@/lib/format";
import { nextInQueue, stopNeeded } from "@/lib/grading/engine";
import { savedJustNow } from "@/lib/grading/moment";
import { queueGroups } from "@/lib/grading/queue-list";
import { cn } from "@/lib/utils";
import { useGradingContext } from "./grading-context";

/** The bar's card: the arrows, then what it's about, then the page's controls. */
export const QUEUE_BAR = "card-surface flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3";

function useQueue() {
  const { src, useGrading } = useGradingContext();
  const queue = useGrading((s) => s.queue);
  const saved = useGrading((s) => s.saved);
  const practice = useGrading((s) => s.practice);
  const graded = queue.filter((s) => s in saved).length;
  // The list holds the first 50 of a longer queue; the counts are of the whole queue.
  const total = practice ? queue.length : Math.max(src.queueTotal ?? 0, queue.length);
  return { queue, saved, practice, graded, total, left: total - graded };
}

/** Previous and next in the queue. A trade graded before isn't in it: next is then the first one still to grade. */
export function QueueArrows({ current }: { current: string }) {
  const { src } = useGradingContext();
  const { queue, saved } = useQueue();
  const at = queue.indexOf(current);
  const previous = at > 0 ? queue[at - 1]! : null;
  const next = at < 0 ? nextInQueue(queue, saved) : (queue[at + 1] ?? null);
  return (
    <nav aria-label="Trades to grade" className="flex shrink-0 gap-1.5 max-sm:gap-4">
      <Arrow slug={previous} label="Previous trade" base={src.basePath}>
        <ChevronLeft aria-hidden strokeWidth={1.5} />
      </Arrow>
      <Arrow slug={next} label="Next trade" base={src.basePath}>
        <ChevronRight aria-hidden strokeWidth={1.5} />
      </Arrow>
    </nav>
  );
}

function Arrow({ slug, label, base, children }: { slug: string | null; label: string; base: string; children: ReactNode }) {
  if (!slug)
    return (
      <Button variant="outline" size="icon-lg" aria-label={label} disabled>
        {children}
      </Button>
    );
  return (
    <Link href={`${base}/${slug}` as Route} aria-label={label} title={label} className={buttonVariants({ variant: "outline", size: "icon-lg" })}>
      {children}
    </Link>
  );
}

/** "Trade 1 of 46", what is graded so far this session, and whether the open trade still needs its stop. */
export function QueuePosition({ current }: { current?: string }) {
  const { src, useGrading } = useGradingContext();
  const draft = useGrading((s) => (current ? s.drafts[current] : undefined));
  const { queue, saved, practice, graded, total, left } = useQueue();
  const at = current ? queue.indexOf(current) : -1;
  const trade = current ? src.trades[current] : undefined;
  const toGrade = left ? `${left} to grade` : "All graded";
  return (
    <p className="type-label flex flex-wrap items-center gap-x-2 text-muted-foreground tabular-nums">
      <span>
        {practice ? "Practice, nothing is saved · " : ""}
        {at >= 0 ? `Trade ${at + 1} of ${total}` : toGrade}
      </span>
      {at >= 0 && graded ? (
        <span className="inline-flex items-center gap-1">
          <Check aria-hidden strokeWidth={2} className={cn("size-3 shrink-0", savedJustNow() && "tick-in")} />
          {graded} graded · {toGrade}
        </span>
      ) : null}
      {trade && !saved[trade.slug] && stopNeeded(trade, draft) ? (
        <span className="inline-flex items-center gap-1 text-warn">
          <TriangleAlert aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-ochre" />
          Stop needed
        </span>
      ) : null}
    </p>
  );
}

/** Every trade in the queue, one line each; results stay neutral, so a loss doesn't sway the grade. */
export function QueueMenu({ current, className }: { current?: string; className?: string }) {
  const { queue } = useQueue();
  if (!queue.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className={className} />}>
        All trades
        <ChevronDown aria-hidden strokeWidth={1.5} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[21rem] max-w-[calc(100vw-2rem)] [scrollbar-color:var(--ct-control-border)_transparent] [scrollbar-width:thin] sm:max-h-[min(var(--available-height),36rem)]">
        <QueueList current={current} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function QueueList({ current }: { current?: string }) {
  const router = useRouter();
  const { src, useGrading, allowHideResults = false } = useGradingContext();
  const { queue, saved, practice, total } = useQueue();
  const drafts = useGrading((s) => s.drafts);
  const storeHideResults = useGrading((s) => s.hideResults);
  const hideResults = allowHideResults && storeHideResults;
  const revealed = useGrading((s) => s.revealed);
  const open = useRef<HTMLElement>(null);
  // It opens on the trade you're grading, however far down the list that is.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      // The list alone scrolls: scrollIntoView would move the page behind it too.
      const row = open.current;
      const list = row?.closest<HTMLElement>("[role=menu]");
      if (row && list) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - row.offsetHeight) / 2;
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const groups = queueGroups(
    queue.flatMap((slug) => {
      const t = src.trades[slug];
      return t ? [{ slug, dateLabel: t.dateLabel, openTime: t.openTime, stop: stopNeeded(t, drafts[slug]), done: slug in saved }] : [];
    }),
  );
  return (
    <>
      {groups.map((group) => (
        <DropdownMenuGroup key={group.title} className="not-first:mt-1 not-first:border-t not-first:border-border not-first:pt-1">
          <DropdownMenuLabel className="type-label flex items-center gap-1.5 px-2.5 py-1.5 font-normal">
            {group.kind === "stop" ? <TriangleAlert aria-hidden strokeWidth={1.5} className="size-3.5 text-ochre" /> : null}
            {group.kind === "graded" ? <Check aria-hidden strokeWidth={2} className="size-3" /> : null}
            {group.title}
          </DropdownMenuLabel>
          {group.rows.map((row) => {
            const t = src.trades[row.slug]!;
            const done = saved[row.slug];
            const hidden = hideResults && !done && !revealed[row.slug];
            const r = hidden ? null : (done?.snapshot?.r ?? (t.rResult.kind === "ok" ? t.rResult.r : null));
            const isOpen = row.slug === current;
            return (
              <DropdownMenuItem
                key={row.slug}
                aria-label={`${t.dateLabel} ${row.time} ${pairLabel(t.pair)} ${t.direction}${r !== null ? ` ${formatR(r)}` : ""}${group.kind === "stop" ? ", stop needed" : ""}`}
                className={cn(
                  "type-label grid min-h-8 cursor-pointer grid-cols-[3.5rem_2.75rem_minmax(0,1fr)_auto] gap-1.5 rounded-sm border-l-3 border-transparent px-2 py-1 tabular-nums max-sm:min-h-11 pointer-coarse:min-h-11",
                  isOpen && "border-primary bg-raised font-medium",
                )}
                render={
                  <Link
                    ref={(el: HTMLAnchorElement | null) => {
                      if (isOpen) open.current = el;
                    }}
                    href={`${src.basePath}/${row.slug}` as Route}
                    aria-current={isOpen ? "page" : undefined}
                  />
                }
              >
                <span className="whitespace-nowrap">{row.day}</span>
                <span className="font-normal text-muted-foreground">{row.time}</span>
                <span className="truncate">
                  {pairLabel(t.pair)} <span className="font-normal text-muted-foreground">{t.direction}</span>
                </span>
                <span className="font-normal text-muted-foreground">{r !== null ? formatR(r) : hidden || group.kind === "stop" ? "" : "—"}</span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      ))}
      {total > queue.length ? (
        <p className="type-label border-t border-border px-2.5 py-2 text-muted-foreground">
          The first {queue.length} of {total}. The rest join as you grade.
        </p>
      ) : null}
      {src.practiceQueue && !practice ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="type-label min-h-8 px-2.5"
            onClick={() => {
              if (Object.keys(saved).length && !window.confirm("Practice starts a new set and clears this session's grades. Go on?")) return;
              useGrading.getState().startPractice();
              router.push(`${src.basePath}/${src.practiceQueue![0]}` as Route);
            }}
          >
            Practice on the month
          </DropdownMenuItem>
        </>
      ) : null}
    </>
  );
}
