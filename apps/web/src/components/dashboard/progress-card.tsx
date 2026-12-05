import type { Route } from "next";
import Link from "next/link";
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
 * The live Progress tracker card (5B-ii): the last 13 weeks' day scores, today's score and the
 * perfect-day streak, from the same Progress view as the Progress page (so the two never disagree).
 * The journaling streak (§6, Inter since V1.1 P1-1) isn't built on real data yet, so the perfect-day streak shows,
 * in Inter as on the Progress page (Q66).
 */
export function ProgressCardBody({
  cells,
  today,
  streak,
  todayHref,
}: {
  cells: readonly HeatMapCell[];
  today: { readonly met: number; readonly decided: number; readonly open: number };
  streak: { readonly current: number; readonly best: number };
  todayHref: Route;
}) {
  return (
    <>
      <HeatMap cells={cells} weekdaysOnly />
      <div className="flex flex-col gap-2">
        <p className="type-label flex items-baseline justify-between text-muted-foreground">
          Today&apos;s score
          <span className="type-card-title tabular-nums text-foreground">
            {today.decided ? `${today.met}/${today.decided}` : "—"}
            {today.open ? <span className="type-label ml-2 font-normal text-muted-foreground">{today.open} open</span> : null}
          </span>
        </p>
        <div
          role="meter"
          aria-label={today.decided ? `Today's score: ${today.met} of ${today.decided} decided rules met, ${today.open} open` : `Today's score: nothing decided yet, ${today.open} open`}
          aria-valuemin={0}
          aria-valuemax={Math.max(today.decided, 1)}
          aria-valuenow={today.met}
          aria-valuetext={today.decided ? `${today.met} of ${today.decided} met, ${today.open} open` : `Nothing decided yet, ${today.open} open`}
          className="h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <span className="block h-full rounded-full bg-moonlight" style={{ width: `${today.decided ? (today.met / today.decided) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">Perfect-day streak</p>
          <p className="flex items-baseline gap-2">
            <span className="type-card-title tabular-nums">{streak.current}</span>
            <span className="type-label text-muted-foreground">best {streak.best}</span>
          </p>
        </div>
        <Link href={todayHref} className={buttonVariants({ variant: "secondary" })}>
          Today&apos;s rules
        </Link>
      </div>
    </>
  );
}
