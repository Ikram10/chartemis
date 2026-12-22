import { Clock } from "lucide-react";
import { sessionAt, sessionScheduleForDate, zonedWallTimeToUtc, type ClockSettings, type SessionSetting } from "@chartemis/core";
import { type MoonPhase } from "@/components/glyphs/glyphs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * The session now, in the top bar: a clock and the session's name, the next open in the tooltip.
 * The moon glyph went with the mythos (V1.1 P1-1, Ikram 5 Dec 2026); the phase is still worked out
 * here for any caller that wants it. The sessions and their clock are the user's settings.
 */
const PHASES: readonly MoonPhase[] = ["new", "crescent", "half", "gibbous", "full"];

export type IndicatorSettings = ClockSettings & { readonly sessions: readonly SessionSetting[] };

export interface SessionNow {
  /** Wall-clock date and time in the settings' time zone ("now" for the lab is a fixture). */
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
}

/** The moon for the session at this place in the day's list. */
function phaseOf(session: SessionSetting, sessions: readonly SessionSetting[]): MoonPhase {
  const ordered = [...sessions].sort((a, b) => a.start - b.start);
  const i = ordered.findIndex((s) => s.id === session.id);
  if (ordered.length < 2) return "full";
  return PHASES[Math.round((i * (PHASES.length - 1)) / (ordered.length - 1))]!;
}

/** @param skip sessions not to offer as the next open (blocked today by a news rule; the Today card). */
export function sessionPhase(now: SessionNow, settings: IndicatorSettings, skip: ReadonlySet<string> = new Set()) {
  const instant = zonedWallTimeToUtc(now.year, now.month, now.day, now.hour, now.minute, settings.timeZone);
  const session = sessionAt(instant, settings);
  // The next session that allows entries, on this date's real times (so shifted weeks are right).
  const date = `${now.year}-${String(now.month).padStart(2, "0")}-${String(now.day).padStart(2, "0")}`;
  const opening = sessionScheduleForDate(date, settings)
    .filter((b) => settings.sessions.find((s) => s.id === b.id)?.entriesAllowed && !skip.has(b.id) && b.start.getTime() > instant.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime())[0];
  const wait = opening ? Math.round((opening.start.getTime() - instant.getTime()) / 60_000) : 0;
  const next = opening ? `${opening.label} opens in ${Math.floor(wait / 60)}h ${String(wait % 60).padStart(2, "0")}m` : null;
  return {
    label: session?.label ?? "No session",
    phase: session ? phaseOf(session, settings.sessions) : ("new" as MoonPhase),
    next,
  };
}

/** The moon phase in the top bar, with the session name beside it and the next open in a tooltip. */
export function SessionIndicator({
  now,
  settings,
  alwaysShowLabel = false,
}: {
  now: SessionNow;
  settings: IndicatorSettings;
  alwaysShowLabel?: boolean;
}) {
  const { label, next } = sessionPhase(now, settings);
  return (
    <Tooltip>
      <TooltipTrigger
        className="type-label relative inline-flex h-8 items-center gap-2 rounded-md px-2 pointer-coarse:min-w-11 pointer-coarse:justify-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:after:absolute max-sm:after:-inset-1.5 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5"
        aria-label={`Session: ${label}${next ? `. ${next}` : ""}`}
      >
        <Clock aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
        <span className={alwaysShowLabel ? "inline" : "hidden sm:inline"}>{label}</span>
      </TooltipTrigger>
      <TooltipContent>{next ?? label}</TooltipContent>
    </Tooltip>
  );
}
