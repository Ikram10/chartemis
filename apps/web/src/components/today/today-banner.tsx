import { AlertTriangle, ArrowRight, Check, Circle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { MoonPhaseGlyph, type MoonPhase } from "@/components/glyphs/glyphs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const moonOf = (done: number): MoonPhase => (done >= 3 ? "full" : done === 2 ? "gibbous" : done === 1 ? "crescent" : "new");

/**
 * The Dashboard's Today banner (4D-i, design-direction §2.2): where you are in Prepare → Grade →
 * Close, and the way into Today (your past days' scores are on Progress). Plain words; the moon is the one mythos cue.
 */
export function TodayBanner({
  prepared,
  graded,
  closed,
  ungraded,
  href,
  gradeHref,
  closeHref = `${href}/close`,
  stop = [],
  lastImport = null,
}: {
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
}) {
  const steps = [
    { label: "Prepare", done: prepared },
    { label: ungraded > 0 ? `Grade · ${ungraded} to grade` : "Grade", done: graded },
    { label: "Close", done: closed },
  ];
  const done = steps.filter((s) => s.done).length;
  const current = steps.findIndex((s) => !s.done);
  return (
    <section aria-label="Today" className="card-surface flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
      <div className="flex items-center gap-3">
        <MoonPhaseGlyph phase={moonOf(done)} size={28} aria-hidden />
        <p className="type-body font-medium">Today</p>
      </div>
      <ol className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Today's steps">
        {steps.map((s, i) => (
          <li key={s.label} aria-current={i === current ? "step" : undefined} className={cn("type-label flex items-center gap-1.5", s.done || i === current ? "text-foreground" : "text-muted-foreground")}>
            {s.done ? <Check aria-hidden strokeWidth={2} className="size-3.5" /> : i === current ? <span aria-hidden className="size-2 rounded-full bg-moonlight" /> : <Circle aria-hidden strokeWidth={1.5} className="size-3" />}
            {i === 1 && ungraded > 0 ? (
              <Link href={gradeHref as Route} className="rounded-sm underline underline-offset-4 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring">
                {s.label}
              </Link>
            ) : (
              s.label
            )}
            <span className="sr-only">{s.done ? ", done" : i === current ? ", now" : ", to do"}</span>
          </li>
        ))}
      </ol>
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
      {stop.length || lastImport ? (
        <div className="flex basis-full flex-wrap items-center gap-x-6 gap-y-1 border-t border-border pt-2">
          {stop.length ? (
            <p role="status" className="type-label flex items-start gap-1.5 text-ochre">
              <AlertTriangle aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0" />
              <span>
                <span className="font-medium">Consider stopping for today.</span> {stop.join(" ")}
              </span>
            </p>
          ) : null}
          {lastImport ? (
            <Link href={lastImport.href as Route} className="type-label ml-auto text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {lastImport.text} · Import
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
