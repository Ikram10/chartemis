import { cn } from "@/lib/utils";

export interface RadarAxis {
  /** Label drawn at the corner, e.g. "Win %" or "II". */
  readonly label: string;
  /** Full name for assistive technology. */
  readonly name: string;
  /** 0–100; null for an axis with no data: left out of the shape, never drawn at 0, and labelled "—". */
  readonly value: number | null;
}

export interface ScoreRadarProps {
  readonly axes: readonly RadarAxis[];
  /** Names the chart for assistive technology. */
  readonly title: string;
  /** "display" draws the corner labels in Cinzel (the Discipline radar's Roman numerals). */
  readonly labelVoice?: "interface" | "display";
  /** Print each value beside its vertex. Off for placeholder data. */
  readonly showValues?: boolean;
  readonly size?: number;
  readonly className?: string;
}

const RINGS = [25, 50, 75, 100];
/** Room either side for corner labels, the same for every radar so two of them align. */
const PAD = 72;

/**
 * Polygon radar for the two scores on the Dashboard (design-direction §2.2, §6): six axes for
 * the Health score, five for the Discipline score. Moonlight fill (information), never gold.
 * The scale is always 0–100 from the centre; the outer ring and the 50 and 100 marks make that
 * readable, and values are printed at the vertices so a near-full shape still shows its weak
 * corner.
 */
export function ScoreRadar({
  axes,
  title,
  labelVoice = "interface",
  showValues = true,
  size = 280,
  className,
}: ScoreRadarProps) {
  const c = size / 2;
  const radius = size / 2 - 34;
  const angleOf = (index: number) => (Math.PI * 2 * index) / axes.length - Math.PI / 2;
  const point = (index: number, value: number) => {
    const r = (radius * value) / 100;
    return [c + r * Math.cos(angleOf(index)), c + r * Math.sin(angleOf(index))] as const;
  };
  const polygon = (value: (index: number) => number | null) =>
    axes
      .flatMap((_, i) => {
        const v = value(i);
        return v === null ? [] : [point(i, v).map((n) => n.toFixed(2)).join(",")];
      })
      .join(" ");
  const shown = (v: number | null) => (v === null ? "—" : String(Math.round(v)));

  return (
    <svg
      viewBox={`${-PAD} 0 ${size + PAD * 2} ${size}`}
      width={size + PAD * 2}
      height={size}
      role="img"
      aria-label={`${title}: ${axes.map((a) => `${a.name} ${a.value === null ? "no data" : Math.round(a.value)}`).join(", ")}`}
      className={cn("h-auto max-w-full shrink-0", className)}
    >
      {RINGS.map((ring) => (
        <polygon
          key={ring}
          points={polygon(() => ring)}
          fill="none"
          stroke={ring === 100 ? "var(--chart-cursor)" : "var(--chart-grid)"}
          strokeWidth={1}
        />
      ))}
      {axes.map((_, i) => {
        const [x, y] = point(i, 100);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />;
      })}
      {/* scale marks between the first two axes, clear of any vertex dot or value label */}
      {[50, 100].map((mark) => {
        const [x, y] = point(0.5, mark);
        return (
          <text key={mark} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill="var(--color-muted-foreground)" className="text-[10px] tabular-nums">
            {mark}
          </text>
        );
      })}
      <polygon
        points={polygon((i) => axes[i]!.value)}
        fill="color-mix(in srgb, var(--color-moonlight) 22%, transparent)"
        stroke="var(--color-moonlight)"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {axes.map((axis, i) => {
        if (axis.value === null) return null;
        const [x, y] = point(i, axis.value);
        return (
          <circle key={axis.name} cx={x} cy={y} r={3.5} fill="var(--color-surface)" stroke="var(--color-moonlight)" strokeWidth={2}>
            <title>{`${axis.name}: ${shown(axis.value)}`}</title>
          </circle>
        );
      })}
      {axes.map((axis, i) => {
        const angle = angleOf(i);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const x = c + (radius + 14) * cos;
        const y = c + (radius + 18) * sin;
        const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
        return (
          <text
            key={axis.name}
            x={x}
            y={y}
            textAnchor={anchor}
            dominantBaseline="middle"
            fill="var(--color-muted-foreground)"
            className={labelVoice === "display" ? "font-display text-[14px] font-semibold" : "text-[11px] font-medium"}
          >
            {axis.label}
            {showValues ? (
              <tspan dx={6} fill="var(--color-foreground)" className="font-sans text-[11px] font-semibold tabular-nums">
                {shown(axis.value)}
              </tspan>
            ) : null}
          </text>
        );
      })}
    </svg>
  );
}

export interface ScoreBarProps {
  /** 0–100, or null when the score is not available. */
  readonly value: number | null;
  readonly label: string;
  /** The 0–100 scale under the bar; off where a numeral beside it already gives the value. */
  readonly ticks?: boolean;
  readonly className?: string;
}

const TICKS = [0, 20, 40, 60, 80, 100];

/** The 0–100 bar under a score radar. */
export function ScoreBar({ value, label, ticks = true, className }: ScoreBarProps) {
  return (
    <div
      className={cn("flex w-full max-w-64 flex-col gap-1.5", className)}
      role="img"
      aria-label={value === null ? `${label}: not available` : `${label}: ${value} out of 100`}
    >
      <div className="relative h-1.5 rounded-full bg-raised">
        {value === null ? null : (
          <span className="absolute inset-y-0 left-0 rounded-full bg-moonlight" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
        )}
      </div>
      {ticks ? (
        <div className="type-micro flex justify-between text-muted-foreground tabular-nums" aria-hidden>
          {TICKS.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
