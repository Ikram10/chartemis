"use client";

/**
 * The discipline streak in the top bar (UI upgrade PR 2, Ikram 10 Dec 2026): a small number, with
 * the laurel once a mark (5, 10, 25, 50) is reached, linking to Progress. The app passes a promise
 * from the `(app)` layout, so the read streams in behind the page; the lab passes the fixture month's.
 * Nothing shows before the first day of a streak, and nothing while it loads.
 */
import type { Route } from "next";
import Link from "@/components/ui/link";
import { createContext, Suspense, use, useContext, type ReactNode } from "react";
import { LaurelGlyph } from "@/components/glyphs/glyphs";
import { cn } from "@/lib/utils";
import { usePremiumDesign } from "./use-premium-design";

export interface ShellStreak {
  readonly current: number;
  readonly best: number;
  readonly mark: number | null;
  readonly href: string;
}

type StreakValue = ShellStreak | null | Promise<ShellStreak | null>;

const StreakContext = createContext<StreakValue>(null);

export function StreakProvider({ streak, children }: { streak: StreakValue; children: ReactNode }) {
  return <StreakContext.Provider value={streak}>{children}</StreakContext.Provider>;
}

function Streak({ streak }: { streak: ShellStreak | null }) {
  const premium = usePremiumDesign();
  if (!streak || streak.current < 1) return null;
  const days = streak.current === 1 ? "day" : "days";
  return (
    <Link
      href={streak.href as Route}
      title={`Discipline streak · best ${streak.best}`}
      className={cn(
        "type-label inline-flex h-8 items-center gap-0.5 rounded-md px-1 sm:gap-1 sm:px-2 font-medium tabular-nums text-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring",
        premium &&
          "relative max-sm:min-w-11 max-sm:justify-center pointer-coarse:min-w-11 pointer-coarse:justify-center max-sm:after:absolute max-sm:after:-inset-y-1.5 max-sm:after:inset-x-0 pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:inset-x-0",
      )}
    >
      {streak.mark ? (
        <span aria-hidden className="inline-flex text-bronze max-sm:hidden">
          <LaurelGlyph size={14} />
        </span>
      ) : null}
      {streak.current}
      <span className="font-normal text-muted-foreground sm:hidden">d</span>
      <span className="font-normal text-muted-foreground max-sm:hidden">{` ${days}`}</span>
      {/* The spoken name starts with what is drawn, so "click 13 days" works by voice. */}
      <span className="sr-only">{` discipline streak, best ${streak.best}${streak.mark ? `, ${streak.mark}-day mark` : ""}. Open Progress`}</span>
    </Link>
  );
}

function FromPromise({ promise }: { promise: Promise<ShellStreak | null> }) {
  return <Streak streak={use(promise)} />;
}

export function StreakIndicator() {
  const value = useContext(StreakContext);
  if (!value) return null;
  if (typeof (value as PromiseLike<unknown>).then === "function")
    return (
      <Suspense fallback={null}>
        <FromPromise promise={value as Promise<ShellStreak | null>} />
      </Suspense>
    );
  return <Streak streak={value as ShellStreak} />;
}
