import type { ScorePoint } from "@/lib/progress/view";
import { cn } from "@/lib/utils";

/**
 * The last 30 day scores as one quiet line (UI upgrade PR 4, Ikram 10 Dec 2026): 0 to 100% on a fixed
 * scale, so a flat line at the top reads as a run of kept days. Muted ink, the latest point marked; the
 * figures themselves are in the text beside it, so the picture is hidden from screen readers.
 */
export function ScoreSparkline({ points, className }: { points: readonly ScorePoint[]; className?: string }) {
  if (points.length < 2) return null;
  const w = 120;
  const h = 28;
  const pad = 2;
  const x = (i: number) => pad + (i * (w - pad * 2)) / (points.length - 1);
  const y = (s: number) => pad + (1 - s) * (h - pad * 2);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(" ");
  const last = points.at(-1)!;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true" className={cn("shrink-0 overflow-visible text-muted-foreground", className)}>
      <line x1={pad} x2={w - pad} y1={y(1)} y2={y(1)} className="stroke-border" strokeWidth={1} strokeDasharray="2 3" />
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(last.score)} r={2.5} className="fill-foreground" />
    </svg>
  );
}
