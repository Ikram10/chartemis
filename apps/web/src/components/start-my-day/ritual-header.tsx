"use client";

import { Check, ChevronDown, Circle, Download, Square } from "lucide-react";
import Link from "next/link";
import { BowGlyph, MoonPhaseGlyph, type MoonPhase } from "@/components/glyphs/glyphs";
import { Button } from "@/components/ui/button";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { cn } from "@/lib/utils";
import { LAB_NOW_UK, RITUAL_STAGES, SESSION_START, sessionLength } from "@/lab/start-my-day-data";

export type RitualTab = "plan" | "review";

const TABS: readonly { id: RitualTab; label: string }[] = [
  { id: "plan", label: "Plan & Trade" },
  { id: "review", label: "Review your day" },
];

/** One moon fills as the stages complete, new → full (design-direction §6). */
const PROGRESS_PHASE: readonly MoonPhase[] = ["new", "crescent", "half", "gibbous", "full", "full"];

/**
 * Start My Day header (design-direction §2.6): date and the trading-session timer on the left,
 * the two tabs in the middle, import and account on the right; under it the ritual stages with
 * the bow glyph and the moon (a signature moment, §6).
 */
export function RitualHeader({ tab }: { tab: RitualTab }) {
  const done = RITUAL_STAGES.filter((s) => s.state === "done").length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="type-page-title">Start my day</h1>
          <p className="type-label text-muted-foreground">Thursday, 19 November 2026</p>
        </div>
        <nav aria-label="Start my day" className="order-last inline-flex h-9 w-full max-w-fit items-center gap-0.5 rounded-md bg-raised p-0.5 xl:order-none xl:w-auto">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={`/lab/start-my-day/${t.id}`}
              aria-current={t.id === tab ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-sm px-4 text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
                t.id === tab ? "segment-active" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary">
            <Download aria-hidden strokeWidth={1.5} /> Import trades
          </Button>
          <Button variant="secondary">
            FTMO 100k · Challenge <ChevronDown aria-hidden strokeWidth={1.5} />
          </Button>
          <ViewModeSwitch />
        </div>
      </div>

      <div className="card-surface flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
        <div className="flex items-center gap-3">
          <BowGlyph size={24} aria-hidden className="text-bronze" />
          <MoonPhaseGlyph phase={PROGRESS_PHASE[done]!} size={24} title={`${done} of ${RITUAL_STAGES.length} stages done`} />
        </div>
        <ol className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Ritual stages">
          {RITUAL_STAGES.map((stage) => (
            <li
              key={stage.id}
              aria-current={stage.state === "current" ? "step" : undefined}
              className="type-label flex items-center gap-1.5 text-muted-foreground"
            >
              {stage.state === "done" ? (
                <Check aria-hidden strokeWidth={2} className="size-3.5 text-foreground" />
              ) : stage.state === "current" ? (
                <span aria-hidden className="size-2 rounded-full bg-moonlight" />
              ) : (
                <Circle aria-hidden strokeWidth={1.5} className="size-3" />
              )}
              <span className={cn(stage.state !== "todo" && "text-foreground")}>{stage.label}</span>
              {stage.state === "done" && stage.at ? <span className="tabular-nums">{stage.at}</span> : null}
              <span className="sr-only">{stage.state === "done" ? ", done" : stage.state === "current" ? ", now" : ", to do"}</span>
            </li>
          ))}
        </ol>
        <div className="ml-auto flex items-center gap-3">
          <p className="type-label tabular-nums">
            <span className="text-muted-foreground">Trading since {SESSION_START} · </span>
            <span className="font-semibold">{sessionLength(SESSION_START, LAB_NOW_UK)}</span>
          </p>
          <Button variant="secondary" size="sm">
            <Square aria-hidden strokeWidth={1.5} /> Stop trading
          </Button>
        </div>
      </div>
    </div>
  );
}
