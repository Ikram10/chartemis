import { cn } from "@/lib/utils";

/**
 * The three small visuals that sit at the right of a KPI widget (design-direction §2.2):
 * the win split, the profit beam and the two-bar. Plain SVG so they stay crisp at 96×56 and follow the
 * theme through CSS variables. Each carries its numbers as text, never colour alone.
 */

const COLOR = {
  win: "var(--color-laurel)",
  loss: "var(--color-terracotta)",
  breakeven: "var(--color-muted-foreground)",
  track: "var(--color-raised)",
} as const;

function Count({ value, tone, label }: { value: number; tone: string; label: string }) {
  return (
    <span className={cn("type-micro inline-flex h-4 min-w-5 items-center justify-center rounded-full bg-raised px-1 tabular-nums", tone)}>
      <span className="sr-only">{label} </span>
      {value}
    </span>
  );
}

export interface WinSplitProps {
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  /** What is being counted, for the spoken label: "trades" or "days". */
  readonly unit?: string;
  readonly className?: string;
}

/**
 * One bar split into wins, breakevens and losses, each segment as wide as its share, with the
 * three counts beneath (design refresh Phase 3, Ikram 8 Dec 2026: replaces the semicircle gauge).
 * A part with no trades draws no segment; its count still reads 0.
 */
export function WinSplit({ wins, breakevens, losses, unit = "trades", className }: WinSplitProps) {
  const total = wins + breakevens + losses;
  const parts = [
    { key: "win", value: wins, fill: "bg-laurel" },
    { key: "breakeven", value: breakevens, fill: "bg-muted-foreground/70" },
    { key: "loss", value: losses, fill: "bg-terracotta" },
  ].filter((p) => p.value > 0);

  return (
    <figure
      className={cn("flex w-24 flex-col gap-1.5", className)}
      aria-label={`${wins} winning, ${breakevens} breakeven and ${losses} losing ${unit}`}
    >
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-[3px] bg-raised" aria-hidden>
        {total > 0 ? parts.map((part) => <span key={part.key} className={part.fill} style={{ flexGrow: part.value, flexBasis: 0, minWidth: part.value > 0 ? 3 : 0 }} />) : null}
      </div>
      <figcaption className="flex w-full justify-between" aria-hidden>
        <Count value={wins} tone="text-laurel" label="Wins" />
        <Count value={breakevens} tone="text-muted-foreground" label="Breakeven" />
        <Count value={losses} tone="text-terracotta" label="Losses" />
      </figcaption>
    </figure>
  );
}

export interface ProfitBeamProps {
  /** Gross profit and gross loss as positive amounts, in the same unit. */
  readonly grossProfit: number;
  readonly grossLoss: number;
  /** Spoken label with formatted (or masked) amounts; defaults to the raw numbers. */
  readonly label?: string;
  readonly className?: string;
}

/** The steepest tilt, in degrees, when one side holds everything. */
const BEAM_MAX_TILT = 20;

/**
 * A balance beam for profit factor (design refresh Phase 3): won R hangs on the left, lost R on
 * the right, each weight sized by its share, and the beam tips toward the heavier side. Level
 * means a profit factor of 1. Amounts are in the spoken label and the card's detail line.
 */
export function ProfitBeam({ grossProfit, grossLoss, label, className }: ProfitBeamProps) {
  const total = grossProfit + grossLoss;
  const lean = total > 0 ? (grossProfit - grossLoss) / total : 0;
  // Counter-clockwise (negative) lowers the left end, where the won side hangs.
  const tilt = (-lean * BEAM_MAX_TILT * Math.PI) / 180;
  const cx = 48;
  const cy = 22;
  const half = 36;
  const left = { x: cx - half * Math.cos(tilt), y: cy - half * Math.sin(tilt) };
  const right = { x: cx + half * Math.cos(tilt), y: cy + half * Math.sin(tilt) };
  const weight = (share: number) => (total > 0 ? 4 + 14 * share : 4);
  const wonH = weight(total > 0 ? grossProfit / total : 0);
  const lostH = weight(total > 0 ? grossLoss / total : 0);

  return (
    <svg
      viewBox="0 0 96 60"
      className={cn("h-14 w-24", className)}
      role="img"
      aria-label={label ?? `Gross profit ${grossProfit.toFixed(2)}, gross loss ${grossLoss.toFixed(2)}`}
    >
      {/* the stand */}
      <path d={`M${cx} ${cy} L${cx - 7} 56 L${cx + 7} 56 Z`} fill="var(--chart-cursor)" />
      <line x1={cx - 14} y1={56.5} x2={cx + 14} y2={56.5} stroke="var(--chart-cursor)" strokeWidth={1} />
      {/* hangers and weights stay upright whatever the tilt */}
      <line x1={left.x} y1={left.y} x2={left.x} y2={left.y + 6} stroke="var(--chart-cursor)" strokeWidth={1} />
      <line x1={right.x} y1={right.y} x2={right.x} y2={right.y + 6} stroke="var(--chart-cursor)" strokeWidth={1} />
      {grossProfit > 0 ? <rect x={left.x - 7} y={left.y + 6} width={14} height={wonH} rx={2} fill={COLOR.win} /> : null}
      {grossLoss > 0 ? <rect x={right.x - 7} y={right.y + 6} width={14} height={lostH} rx={2} fill={COLOR.loss} /> : null}
      <line x1={left.x} y1={left.y} x2={right.x} y2={right.y} stroke="var(--color-foreground)" strokeWidth={2} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={2.5} fill="var(--color-foreground)" />
    </svg>
  );
}

export interface TwoBarProps {
  /** Average win and average loss as positive amounts. */
  readonly win: number;
  readonly loss: number;
  readonly winLabel: string;
  readonly lossLabel: string;
  readonly className?: string;
}

/** One bar split by the size of the average win against the average loss, labelled at each end. */
export function TwoBar({ win, loss, winLabel, lossLabel, className }: TwoBarProps) {
  const total = win + loss;
  const winShare = total > 0 ? (win / total) * 100 : 50;

  return (
    <figure className={cn("flex w-full max-w-36 flex-col gap-1.5", className)} aria-label={`Average win ${winLabel}, average loss ${lossLabel}`}>
      <div className="flex h-2 gap-0.5" aria-hidden>
        <span className="rounded-full bg-laurel" style={{ width: `${winShare}%` }} />
        <span className="flex-1 rounded-full bg-terracotta" />
      </div>
      <figcaption className="type-label flex justify-between tabular-nums" aria-hidden>
        <span className="text-laurel">{winLabel}</span>
        <span className="text-terracotta">{lossLabel}</span>
      </figcaption>
    </figure>
  );
}
