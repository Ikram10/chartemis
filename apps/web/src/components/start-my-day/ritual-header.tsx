"use client";

import { CalendarDays, Check, ChevronDown, Circle, Download, Flag, Square } from "lucide-react";
import Link from "next/link";
import { BowGlyph, MoonPhaseGlyph } from "@/components/glyphs/glyphs";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { cn } from "@/lib/utils";
import { LAB_NOW_UK, RITUAL_STAGES, ritualMoonPhase, SESSION_START, sessionLength } from "@/lab/start-my-day-data";

export type RitualTab = "plan" | "review";

const TABS: readonly { id: RitualTab; label: string }[] = [
  { id: "plan", label: "Plan & Trade" },
  { id: "review", label: "Review your day" },
];

/**
 * Start My Day header (design-direction §2.6): title and date on the left, the two tabs, and on
 * the right Import trades, the account and, on Review, Finish my day (the screen's primary
 * action, as in TradeZella). Under it the ritual bar: the bow and the moon that fills stage by
 * stage (a signature moment, §6), and on Plan the trading-session timer.
 */
export function RitualHeader({ tab }: { tab: RitualTab }) {
  const done = RITUAL_STAGES.filter((s) => s.state === "done").length;
  const total = RITUAL_STAGES.length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="type-page-title">Start my day</h1>
          <Button variant="ghost" size="sm" className="text-muted-foreground">
            <CalendarDays aria-hidden strokeWidth={1.5} /> Thu, 19 Nov 2026 <ChevronDown aria-hidden strokeWidth={1.5} />
          </Button>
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
          {tab === "review" ? (
            <Tooltip>
              <TooltipTrigger render={<Button />}>
                <Flag aria-hidden strokeWidth={1.5} /> Finish my day
              </TooltipTrigger>
              <TooltipContent>Closes the session and the day&rsquo;s journal. Import, review and recap are still to do.</TooltipContent>
            </Tooltip>
          ) : null}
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
          <BowGlyph size={32} aria-hidden className="text-bronze" />
          <MoonPhaseGlyph phase={ritualMoonPhase(done, total)} size={40} aria-hidden />
          <p className="type-label text-muted-foreground tabular-nums">
            {done} of {total} stages
          </p>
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
        {tab === "plan" ? (
          <div className="ml-auto flex items-center gap-3">
            <p className="type-label tabular-nums">
              <span className="text-muted-foreground">Trading since {SESSION_START} · </span>
              <span className="font-semibold">{sessionLength(SESSION_START, LAB_NOW_UK)}</span>
            </p>
            <Button variant="secondary" size="sm">
              <Square aria-hidden strokeWidth={1.5} /> Stop trading
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
