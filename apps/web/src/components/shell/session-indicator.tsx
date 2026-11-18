import { SESSIONS, sessionAt, TZ_UK, zonedWallTimeToUtc } from "@chartemis/core";
import { MoonPhaseGlyph, type MoonPhase } from "@/components/glyphs/glyphs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Session moon phase (design-direction §6): Asia new → New York full. Outside every session
 * the moon is new again.
 */
const PHASE: Record<string, MoonPhase> = {
  asia: "new",
  frankfurt: "crescent",
  london: "half",
  lull: "gibbous",
  newYork: "full",
};

export interface SessionNow {
  /** UK wall-clock date and time ("now" for the lab is a fixture). */
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
}

/** New York open in normal-period UK minutes. DST-mismatch weeks are not handled in the lab. */
const NY_OPEN_MIN = SESSIONS.find((s) => s.id === "newYork")!.startUk;

export function sessionPhase(now: SessionNow) {
  const instant = zonedWallTimeToUtc(now.year, now.month, now.day, now.hour, now.minute, TZ_UK);
  const session = sessionAt(instant);
  const minutes = now.hour * 60 + now.minute;
  const toNy = NY_OPEN_MIN - minutes;
  const next = toNy > 0 ? `New York opens in ${Math.floor(toNy / 60)}h ${String(toNy % 60).padStart(2, "0")}m` : null;
  return {
    label: session?.label ?? "No session",
    phase: session ? (PHASE[session.id] ?? "new") : ("new" as MoonPhase),
    next,
  };
}

/** The moon phase in the top bar, with the session name beside it and the next open in a tooltip. */
export function SessionIndicator({ now }: { now: SessionNow }) {
  const { label, phase, next } = sessionPhase(now);
  return (
    <Tooltip>
      <TooltipTrigger
        className="type-label inline-flex h-8 items-center gap-2 rounded-md px-2 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Session: ${label}${next ? `. ${next}` : ""}`}
      >
        <MoonPhaseGlyph phase={phase} size={18} aria-hidden />
        <span className="hidden sm:inline">{label}</span>
      </TooltipTrigger>
      <TooltipContent>{next ?? label}</TooltipContent>
    </Tooltip>
  );
}
