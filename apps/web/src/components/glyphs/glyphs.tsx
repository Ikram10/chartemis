import type { ReactNode, SVGProps } from "react";
import { cn } from "@/lib/utils";

/**
 * The Chartemis glyphs (design-direction §5.6, §6): laurel, meander, moon phases, owl, bow.
 * One 24 grid, 1.5px stroke, round joins, `currentColor`, matching Lucide. They appear only at
 * the signature moments in §6; everywhere else the interface uses plain Lucide icons.
 * The crescent-and-arrow is in logo-mark.tsx and the column in states.tsx.
 */

export interface GlyphProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  readonly size?: number;
  /** Accessible name. Without one the glyph is decorative and hidden from assistive technology. */
  readonly title?: string;
}

function Glyph({ size = 24, title, className, children, ...props }: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      // Strokes stay 1.5px at any display size, so a large glyph reads as line art, not a fat icon.
      className={cn("shrink-0 **:[vector-effect:non-scaling-stroke]", className)}
      {...props}
    >
      {children}
    </svg>
  );
}

/** Laurel wreath: two branches of leaves meeting at the base, open at the top. Achievement. */
export function LaurelGlyph(props: GlyphProps) {
  const leaves = [
    "M6.2 17.6c-1.9-.2-3.1-1.2-3.5-2.9 1.8-.2 3.1.6 3.5 2.9z",
    "M4.6 13.9c-1.6-.9-2.2-2.3-1.9-4 1.6.6 2.4 1.9 1.9 4z",
    "M4.7 9.9C3.7 8.4 3.8 6.9 4.9 5.5c1.2 1.2 1.3 2.7-.2 4.4z",
    "M6.5 6.4c-.3-1.8.4-3.1 2-4 .6 1.6.1 3-2 4z",
  ];
  return (
    <Glyph {...props}>
      <path d="M12 21c-3.6-1-6.3-3.6-7-7.4C4.5 10.700 5.300 7.800 7.800 5" />
      {leaves.map((d) => (
        <path key={d} d={d} />
      ))}
      <g transform="translate(24 0) scale(-1 1)">
        <path d="M12 21c-3.6-1-6.3-3.6-7-7.4C4.5 10.700 5.300 7.800 7.800 5" />
        {leaves.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </Glyph>
  );
}

/** One unit of a Greek key. Tile it horizontally for a border. */
export function MeanderGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <path d="M2 19h20M2 19V5h16v10H8V9h6v2.5" />
    </Glyph>
  );
}

/** Owl, face on: marks an automatic insight. */
export function OwlGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <path d="M5 4.500c1.200 1.200 2.300 1.700 3.500 1.800h7c1.200-.1 2.300-.6 3.500-1.800V13a7 7 0 0 1-14 0z" />
      <circle cx="9.200" cy="10.300" r="2.200" />
      <circle cx="14.800" cy="10.300" r="2.200" />
      <path d="M12 12.200l-1 1.800h2z" />
      <path d="M9.500 20v1.500M14.500 20v1.500" />
      <path d="M10 16l2 1.200 2-1.200" />
    </Glyph>
  );
}

/** Drawn bow with an arrow nocked: Start My Day. */
export function BowGlyph(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <path d="M7 2.500c7 2 11 6 11 9.500s-4 7.500-11 9.500" />
      <path d="M7 2.500L3.500 12 7 21.500" />
      <path d="M3.500 12H21M21 12l-3-2.200M21 12l-3 2.200" />
    </Glyph>
  );
}

export const MOON_PHASES = ["new", "crescent", "half", "gibbous", "full"] as const;
export type MoonPhase = (typeof MOON_PHASES)[number];

/** Share of the disc that is lit, and where the terminator sits, per phase. */
const TERMINATOR: Record<Exclude<MoonPhase, "new" | "full">, string> = {
  // lit limb on the right; the terminator is an ellipse arc
  crescent: "M12 3a9 9 0 0 1 0 18a5.200 9 0 0 0 0-18z",
  half: "M12 3a9 9 0 0 1 0 18z",
  gibbous: "M12 3a9 9 0 0 1 0 18a5.200 9 0 0 1 0-18z",
};

export interface MoonPhaseGlyphProps extends GlyphProps {
  readonly phase: MoonPhase;
}

/**
 * Moon phase for the session indicator and the Start My Day stages (new → full). The lit part
 * is always `phase-lit` and the dark part `phase-shadow`, so phases read the same way round in
 * both themes; a muted outline keeps the disc visible on either ground.
 */
export function MoonPhaseGlyph({ phase, ...props }: MoonPhaseGlyphProps) {
  return (
    <Glyph {...props} stroke="none">
      <circle cx="12" cy="12" r="9" fill={phase === "full" ? "var(--color-phase-lit)" : "var(--color-phase-shadow)"} />
      {phase !== "new" && phase !== "full" ? <path d={TERMINATOR[phase]} fill="var(--color-phase-lit)" /> : null}
      <circle cx="12" cy="12" r="9" fill="none" stroke="var(--color-muted-foreground)" strokeWidth={1.5} />
    </Glyph>
  );
}
