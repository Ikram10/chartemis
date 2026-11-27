import { ArrowRight, Check, Circle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { MoonPhaseGlyph, type MoonPhase } from "@/components/glyphs/glyphs";
import { cn } from "@/lib/utils";

const moonOf = (done: number): MoonPhase => (done >= 3 ? "full" : done === 2 ? "gibbous" : done === 1 ? "crescent" : "new");

/**
 * The Dashboard's Today banner (4D-i, design-direction §2.2): where you are in Prepare → Grade →
 * Close, yesterday's day score, and the way into Today. Plain words; the moon is the one mythos cue.
 */
export function TodayBanner({
  prepared,
  graded,
  closed,
  ungraded,
  yesterday,
  href,
}: {
  prepared: boolean;
  graded: boolean;
  closed: boolean;
  ungraded: number;
  /** Yesterday's (the last scored day before today) rules met of decided; null when nothing was decided. */
  yesterday: { readonly met: number; readonly decided: number; readonly label: string } | null;
  href: string;
}) {
  const steps = [
    { label: "Prepare", done: prepared },
    { label: ungraded > 0 ? `Grade · ${ungraded} to grade` : "Grade", done: graded },
    { label: "Close", done: closed },
  ];
  const done = steps.filter((s) => s.done).length;
  return (
    <section aria-label="Today" className="card-surface flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
      <div className="flex items-center gap-3">
        <MoonPhaseGlyph phase={moonOf(done)} size={28} aria-hidden />
        <p className="type-body font-medium">Today</p>
      </div>
      <ol className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Today's steps">
        {steps.map((s) => (
          <li key={s.label} className={cn("type-label flex items-center gap-1.5", s.done ? "text-foreground" : "text-muted-foreground")}>
            {s.done ? <Check aria-hidden strokeWidth={2} className="size-3.5" /> : <Circle aria-hidden strokeWidth={1.5} className="size-3" />}
            {s.label}
            <span className="sr-only">{s.done ? ", done" : ", to do"}</span>
          </li>
        ))}
      </ol>
      {yesterday ? (
        <p className="type-label text-muted-foreground tabular-nums">
          {yesterday.label}: {yesterday.met} of {yesterday.decided} rules met
        </p>
      ) : null}
      <Link href={href as Route} className="type-label ml-auto inline-flex items-center gap-1 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {done === 3 ? "View today" : prepared ? "Continue today" : "Start today"} <ArrowRight aria-hidden strokeWidth={1.5} className="size-3.5" />
      </Link>
    </section>
  );
}
