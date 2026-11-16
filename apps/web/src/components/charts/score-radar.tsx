import { cn } from "@/lib/utils";

export interface RadarAxis {
  /** Short label drawn at the corner, e.g. "Win %" or "II". */
  readonly label: string;
  /** Full name for assistive technology and the list beside the chart. */
  readonly name: string;
  /** 0–100. */
  readonly value: number;
}

export interface ScoreRadarProps {
  readonly axes: readonly RadarAxis[];
  /** Names the chart for assistive technology. */
  readonly title: string;
  /** "display" draws the corner labels in Cinzel (the Discipline radar's Roman numerals). */
  readonly labelVoice?: "interface" | "display";
  readonly size?: number;
  readonly className?: string;
}

const RINGS = [25, 50, 75, 100];

/**
 * Polygon radar for the two scores on the Dashboard (design-direction §2.2, §6): six axes for
 * the Health score, five for the Discipline score. Moonlight fill (information), never gold.
 * The values are also given as text by the caller; the chart is not the only place they appear.
 */
export function ScoreRadar({ axes, title, labelVoice = "interface", size = 240, className }: ScoreRadarProps) {
  // Room either side for the corner labels, so long names are never clipped.
  const pad = labelVoice === "display" ? 8 : 64;
  const c = size / 2;
  const radius = size / 2 - 34;
  const point = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / axes.length - Math.PI / 2;
    const r = (radius * value) / 100;
    return [c + r * Math.cos(angle), c + r * Math.sin(angle)] as const;
  };
  const polygon = (value: (index: number) => number) =>
    axes.map((_, i) => point(i, value(i)).map((n) => n.toFixed(2)).join(",")).join(" ");

  return (
    <svg
      viewBox={`${-pad} 0 ${size + pad * 2} ${size}`}
      width={size + pad * 2}
      height={size}
      role="img"
      aria-label={`${title}: ${axes.map((a) => `${a.name} ${Math.round(a.value)}`).join(", ")}`}
      className={cn("max-w-full shrink-0", className)}
    >
      {RINGS.map((ring) => (
        <polygon key={ring} points={polygon(() => ring)} fill="none" stroke="var(--chart-grid)" strokeWidth={1} />
      ))}
      {axes.map((_, i) => {
        const [x, y] = point(i, 100);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />;
      })}
      <polygon
        points={polygon((i) => axes[i]!.value)}
        fill="color-mix(in srgb, var(--color-moonlight) 22%, transparent)"
        stroke="var(--color-moonlight)"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {axes.map((axis, i) => {
        const [x, y] = point(i, axis.value);
        return <circle key={axis.name} cx={x} cy={y} r={3} fill="var(--color-surface)" stroke="var(--color-moonlight)" strokeWidth={2} />;
      })}
      {axes.map((axis, i) => {
        const angle = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
        const x = c + (radius + 14) * Math.cos(angle);
        const y = c + (radius + 16) * Math.sin(angle);
        const anchor = Math.abs(Math.cos(angle)) < 0.2 ? "middle" : Math.cos(angle) > 0 ? "start" : "end";
        return (
          <text
            key={axis.name}
            x={x}
            y={y}
            textAnchor={anchor}
            dominantBaseline="middle"
            fill="var(--color-muted-foreground)"
            className={labelVoice === "display" ? "font-display text-[13px] font-semibold" : "text-[11px] font-medium"}
          >
            {axis.label}
          </text>
        );
      })}
    </svg>
  );
}
