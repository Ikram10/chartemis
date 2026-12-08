/**
 * The hunt line's end (design refresh, Ikram 7 Dec 2026): the logo's arrowhead at the last point of the
 * cumulative R curve, pointing along the last move. Passed to a recharts Area or Line as `dot`, it draws
 * nothing on every point but the last. Brass fill with a surface edge, so it reads on the fill below.
 */
interface DotProps {
  readonly index?: number;
  readonly cx?: number;
  readonly cy?: number;
  readonly points?: readonly { readonly x?: number | null; readonly y?: number | null }[];
}

/** Angle in degrees of the last segment, screen coordinates (0 = right, positive = down). */
export function lastSegmentAngle(points: DotProps["points"]): number {
  const valid = (points ?? []).filter((p): p is { x: number; y: number } => typeof p.x === "number" && typeof p.y === "number");
  if (valid.length < 2) return 0;
  const a = valid[valid.length - 2]!;
  const b = valid[valid.length - 1]!;
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

export function huntLineEnd(colour: string, surface: string) {
  return function HuntLineEnd({ index = 0, cx, cy, points }: DotProps) {
    const last = (points?.length ?? 0) - 1;
    if (index !== last || typeof cx !== "number" || typeof cy !== "number") return <g key={`end-${index}`} />;
    const angle = lastSegmentAngle(points);
    return (
      <g key={`end-${index}`} transform={`translate(${cx} ${cy}) rotate(${angle})`} data-testid="hunt-line-end" aria-hidden>
        {/* An arrowhead with a notched back, like the logo's arrow. Its tip sits on the point. */}
        <path className="hunt-arrow" d="M 3 0 L -11 -7 L -7 0 L -11 7 Z" fill={colour} stroke={surface} strokeWidth={1.5} strokeLinejoin="round" />
      </g>
    );
  };
}
