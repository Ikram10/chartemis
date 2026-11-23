import type { ReactNode, SVGProps } from "react";
import { cn } from "@/lib/utils";

/**
 * The Chartemis glyphs (design-direction §5.6, §6): laurel, meander, moon phases, owl, bow.
 * One 24 grid, 1.5px stroke that does not scale, round joins, `currentColor`, matching Lucide.
 * They appear only at the signature moments in §6; everywhere else the interface uses plain
 * Lucide icons. The crescent-and-arrow is in logo-mark.tsx and the column in states.tsx.
 */

export interface GlyphProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  readonly size?: number;
  /** Accessible name. Without one the glyph is decorative and hidden from assistive technology. */
  readonly title?: string;
}

function Glyph({
  size = 24,
  title,
  className,
  children,
  viewBox = "0 0 24 24",
  width,
  ...props
}: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      viewBox={viewBox}
      width={width ?? size}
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

/* --------------------------------------- Laurel --------------------------------------- */

const LAUREL = { cx: 12, cy: 11.3, r: 8 } as const;
const onStem = (deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [LAUREL.cx + LAUREL.r * Math.cos(a), LAUREL.cy + LAUREL.r * Math.sin(a)] as const;
};
const n = (value: number) => value.toFixed(2);

/** One almond leaf growing from the stem at `deg`, leaning outside or inside the wreath. */
function leaf(deg: number, side: 1 | -1, length = 4.7, halfWidth = 1.25): string {
  const [bx, by] = onStem(deg);
  // direction of travel up the left stem (clockwise), turned 35° away from the stem
  const travel = ((deg + 90) * Math.PI) / 180 + side * ((35 * Math.PI) / 180);
  const [tx, ty] = [bx + length * Math.cos(travel), by + length * Math.sin(travel)];
  const [mx, my] = [(bx + tx) / 2, (by + ty) / 2];
  const [px, py] = [-Math.sin(travel) * halfWidth, Math.cos(travel) * halfWidth];
  return `M${n(bx)} ${n(by)}Q${n(mx + px)} ${n(my + py)} ${n(tx)} ${n(ty)}Q${n(mx - px)} ${n(my - py)} ${n(bx)} ${n(by)}Z`;
}

const LEAVES = [118, 140, 162, 184, 206, 228].map((deg, i) => leaf(deg, i % 2 === 0 ? 1 : -1));
/** At 20px and below: four drawn leaves and a thin stem a side, so the wreath still reads as a laurel. */
const TINY_LEAVES = [
  "M10.6 20.7C7.9 21.1 5.3 19.9 3.9 17.6C6.8 17 9.4 18.2 10.6 20.7Z",
  "M6.6 16.4C4.1 15.7 2.4 13.5 2.3 10.8C4.9 11.3 6.8 13.5 6.6 16.4Z",
  "M5.7 10.7C3.8 9 3.3 6.4 4.4 4C6.5 5.5 7.1 8.2 5.7 10.7Z",
  "M8.3 6.3C7.6 4.4 8.2 2.4 9.9 1.3C10.8 3.2 10.2 5.3 8.3 6.3Z",
];
const TINY_STEM = "M11.6 21.6C7.2 20.3 5.4 16 5.9 11.6C6.2 9.4 7.1 7.7 8.3 6.3";
const [stemStartX, stemStartY] = onStem(104);
const [stemEndX, stemEndY] = onStem(236);
const STEM = `M${n(stemStartX)} ${n(stemStartY)}A${LAUREL.r} ${LAUREL.r} 0 0 1 ${n(stemEndX)} ${n(stemEndY)}`;

/**
 * Laurel wreath: two branches of almond leaves, tied where the stems cross at the base and
 * open at the top. At small sizes the leaves are filled so the wreath stays legible.
 * Achievement only.
 */
export function LaurelGlyph({ size = 24, ...props }: GlyphProps) {
  if (size <= 20) {
    const tiny = (
      <>
        {TINY_LEAVES.map((d) => (
          <path key={d} d={d} fill="currentColor" stroke="none" />
        ))}
        <path d={TINY_STEM} strokeWidth={1.1} />
      </>
    );
    return (
      <Glyph size={size} {...props}>
        {tiny}
        <g transform="translate(24 0) scale(-1 1)">{tiny}</g>
      </Glyph>
    );
  }
  const small = size <= 28;
  const branch = (
    <>
      <path d={STEM} />
      {LEAVES.map((d) => (
        <path key={d} d={d} fill={small ? "currentColor" : "none"} stroke={small ? "none" : undefined} />
      ))}
    </>
  );
  return (
    <Glyph size={size} {...props}>
      {branch}
      <g transform="translate(24 0) scale(-1 1)">{branch}</g>
      {small ? null : <path d="M10.2 20.6l3.200-2.100M13.8 20.6l-3.200-2.100" />}
    </Glyph>
  );
}

/* --------------------------------------- Meander --------------------------------------- */

/**
 * One unit of a Greek key on a 3-unit module, 15 wide. Units tile edge to edge: the base
 * line runs through and every gap is equal. Use `MeanderBorder` for a run of them.
 */
export function MeanderGlyph({ size = 24, ...props }: GlyphProps) {
  return (
    <Glyph size={size} width={(size * 15) / 24} viewBox="0 0 15 24" strokeLinecap="square" strokeLinejoin="miter" {...props}>
      <path d="M0 19H15V7H3V16H12V10H6V13" />
    </Glyph>
  );
}

/** A horizontal run of the meander, for dividers at signature moments. */
export function MeanderBorder({ units = 6, size = 24, className }: { units?: number; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex", className)} aria-hidden>
      {Array.from({ length: units }, (_, i) => (
        <MeanderGlyph key={i} size={size} />
      ))}
    </span>
  );
}

/* ----------------------------------------- Owl ----------------------------------------- */

/**
 * Owl, face on, after the Athenian coin: one brow line from tuft to tuft dipping to the beak,
 * round eyes with pupils, a short beak and breast ticks. Marks an automatic insight. At 24px
 * and below it reduces to the head, the brow and two solid eyes.
 */
export function OwlGlyph({ size = 24, ...props }: GlyphProps) {
  const small = size <= 28;
  return (
    <Glyph size={size} {...props}>
      <path d="M5 5v8a7 7 0 0 0 14 0V5" />
      <path d="M5 5c2.500 2.500 5 3 7 6 2-3 4.500-3.500 7-6" />
      {small ? (
        <>
          <circle cx="8.700" cy="12.600" r="1.400" fill="currentColor" stroke="none" />
          <circle cx="15.300" cy="12.600" r="1.400" fill="currentColor" stroke="none" />
        </>
      ) : (
        <>
          <circle cx="8.600" cy="12.600" r="2.400" />
          <circle cx="15.400" cy="12.600" r="2.400" />
          <circle cx="8.600" cy="12.600" r="0.900" fill="currentColor" stroke="none" />
          <circle cx="15.400" cy="12.600" r="0.900" fill="currentColor" stroke="none" />
          <path d="M12 13v1.800" />
          <path d="M10.200 17.300v1.300M12 17.800v1.300M13.800 17.300v1.300" />
        </>
      )}
    </Glyph>
  );
}

/* ----------------------------------------- Bow ----------------------------------------- */

/**
 * Recurve bow at full draw with an arrow nocked: curled limb tips, a wrapped grip, the string
 * drawn back to the nock, and a fletched arrow pointing right. Start My Day.
 */
export function BowGlyph({ size = 24, ...props }: GlyphProps) {
  const small = size <= 28;
  return (
    <Glyph size={size} {...props}>
      {/* limbs with recurved tips */}
      <path d="M8 2.500c-1.400.300-1.600 1.600-.600 2.400 6 3 9 5 9 7.100s-3 4.100-9 7.100c-1 .800-.800 2.100.600 2.400" />
      {/* string through the nock */}
      <path d="M8 2.500L5.500 12 8 21.500" />
      {/* arrow */}
      <path d="M5.500 12H22M22 12l-2.500-1.800M22 12l-2.500 1.800" />
      {small ? null : (
        <>
          <path d="M7.300 12l-1.200-1.300M7.300 12l-1.200 1.300M9 12l-1.200-1.300M9 12l-1.200 1.300" />
          {/* grip */}
          <path d="M15.800 10.600v2.800M17 10.600v2.800" />
        </>
      )}
    </Glyph>
  );
}

/* -------------------------------------- Moon phases -------------------------------------- */

export const MOON_PHASES = ["new", "crescent", "half", "gibbous", "full"] as const;
export type MoonPhase = (typeof MOON_PHASES)[number];

/** The lit part, right-hand limb, per phase. The terminator is half an ellipse. */
const LIT: Record<Exclude<MoonPhase, "new" | "full">, string> = {
  crescent: "M12 3.500a8.500 8.500 0 0 1 0 17a4.200 8.500 0 0 0 0-17z",
  half: "M12 3.500a8.500 8.500 0 0 1 0 17z",
  gibbous: "M12 3.500a8.500 8.500 0 0 1 0 17a4.200 8.500 0 0 1 0-17z",
};

export interface MoonPhaseGlyphProps extends GlyphProps {
  readonly phase: MoonPhase;
}

/**
 * Moon phase for the session indicator and the Start My Day stages (new → full).
 * The moon always sits on its own night disc (`phase-shadow`), so in both themes "more lit"
 * means "lighter" and the five states read in the same order. A new moon is the dark disc
 * with a thin rim; a full moon is the whole disc lit.
 */
export function MoonPhaseGlyph({ phase, ...props }: MoonPhaseGlyphProps) {
  return (
    <Glyph {...props} stroke="none">
      <circle cx="12" cy="12" r="11" fill="var(--color-phase-shadow)" />
      {phase === "full" ? <circle cx="12" cy="12" r="8.500" fill="var(--color-phase-lit)" /> : null}
      {phase !== "new" && phase !== "full" ? <path d={LIT[phase]} fill="var(--color-phase-lit)" /> : null}
      <circle
        cx="12"
        cy="12"
        r="8.500"
        fill="none"
        // The empty moon has only its rim, so it is drawn clearer than on the lit phases.
        stroke={`color-mix(in srgb, var(--color-phase-lit) ${phase === "new" ? "80%" : "45%"}, var(--color-phase-shadow))`}
        strokeWidth={phase === "new" ? 1.25 : 1}
      />
    </Glyph>
  );
}
