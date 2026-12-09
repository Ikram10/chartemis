import type { Route } from "next";
import Link from "next/link";
import { InfoTip } from "@/components/info-tip";
import { DISCIPLINE_STREAK_TIP, DisciplineMark } from "@/components/progress/discipline-streak";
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
 * The Progress tracker card (5B-ii): the last 13 weeks' day scores, today's score and the
 * discipline streak (audit P2-1), from the same Progress view as the Progress page (so the two never
 * disagree). The lab's Dashboard passes the fixture month's view.
 */
export function ProgressCardBody({
  cells,
  today,
  streak,
  todayHref,
}: {
  cells: readonly HeatMapCell[];
  today: { readonly met: number; readonly decided: number; readonly open: number };
  streak: { readonly current: number; readonly best: number; readonly mark: number | null };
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
          <p className="type-label flex items-center gap-1.5 text-muted-foreground">
            Discipline streak
            <InfoTip label="About the discipline streak" text={DISCIPLINE_STREAK_TIP} />
          </p>
          <p className="flex flex-wrap items-baseline gap-2">
            <span className="type-card-title tabular-nums">{streak.current}</span>
            <span className="type-label text-muted-foreground">{`${streak.current === 1 ? "day" : "days"} · best ${streak.best}`}</span>
            <DisciplineMark mark={streak.mark} />
          </p>
        </div>
        <Link href={todayHref} className={buttonVariants({ variant: "secondary" })}>
          Today&apos;s rules
        </Link>
      </div>
    </>
  );
}
