import type { Route } from "next";
import Link from "@/components/ui/link";
import { HeatMap, type HeatMapCell } from "@/components/heat-map";
import { buttonVariants } from "@/components/ui/button";

/** The Progress tracker card's header link: the Progress page. */
export function ProgressAside({ href }: { href: Route }) {
  return (
    <Link href={href} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      Open Progress
    </Link>
  );
}

/**
 * The Progress tracker card (5B-ii; slim since UI upgrade PR 2, Ikram 10 Dec 2026): the last 13 weeks'
 * day scores and today's score, from the same Progress view as the Progress page (so the two never
 * disagree). The discipline streak lives in the top bar, so the card doesn't repeat it.
 */
export function ProgressCardBody({
  cells,
  today,
  todayHref,
  norm = null,
}: {
  cells: readonly HeatMapCell[];
  today: { readonly met: number; readonly decided: number; readonly open: number };
  todayHref: Route;
  /** Your 30-day average day score, 0–1 (UI upgrade PR 4): today against your norm. */
  norm?: number | null;
}) {
  return (
    <>
      <HeatMap cells={cells} weekdaysOnly />
      <div className="flex flex-col gap-2">
        <p className="type-label flex items-baseline justify-between text-muted-foreground">
          Today&apos;s score
          <span className="type-figure text-foreground">
            {today.decided ? `${today.met}/${today.decided}` : "—"}
            {today.open ? <span className="type-label ml-2 font-normal text-muted-foreground">{today.open} open</span> : null}
          </span>
        </p>
        <div
          role="meter"
          aria-label={today.decided ? `Today's score: ${today.met} of ${today.decided} daily checks met, ${today.open} open` : `Today's score: nothing decided yet, ${today.open} open`}
          aria-valuemin={0}
          aria-valuemax={Math.max(today.decided, 1)}
          aria-valuenow={today.met}
          aria-valuetext={today.decided ? `${today.met} of ${today.decided} met, ${today.open} open` : `Nothing decided yet, ${today.open} open`}
          className="h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <span className="block h-full rounded-full bg-moonlight" style={{ width: `${today.decided ? (today.met / today.decided) * 100 : 0}%` }} />
        </div>
        {norm !== null ? <p className="type-label text-muted-foreground tabular-nums">30-day average {Math.round(norm * 100)}%</p> : null}
      </div>
      <Link href={todayHref} className={buttonVariants({ variant: "ghost", size: "sm", className: "self-end" })}>
        Today&apos;s checks
      </Link>
    </>
  );
}
