import { cn } from "@/lib/utils";

/**
 * The three small visuals that sit at the right of a KPI widget (design-direction §2.2):
 * semicircle gauge, ring and two-bar. Plain SVG so they stay crisp at 96×56 and follow the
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

export interface WinGaugeProps {
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  /** What is being counted, for the spoken label: "trades" or "days". */
  readonly unit?: string;
  readonly className?: string;
}

/** Semicircle split into wins, breakevens and losses, with the three counts beneath. */
export function WinGauge({ wins, breakevens, losses, unit = "trades", className }: WinGaugeProps) {
  const total = wins + breakevens + losses;
  const r = 34;
  const length = Math.PI * r;
  const gap = 3;
  const parts = [
    { key: "win", value: wins, color: COLOR.win },
    { key: "breakeven", value: breakevens, color: COLOR.breakeven },
    { key: "loss", value: losses, color: COLOR.loss },
  ].filter((p) => p.value > 0);
  const usable = length - gap * Math.max(0, parts.length - 1);
  let offset = 0;

  return (
    <figure
      className={cn("flex w-24 flex-col items-center gap-1", className)}
      aria-label={`${wins} winning, ${breakevens} breakeven and ${losses} losing ${unit}`}
    >
      <svg viewBox="0 0 80 44" className="w-full" aria-hidden>
        <path d="M6 40 A34 34 0 0 1 74 40" fill="none" stroke={COLOR.track} strokeWidth={6} strokeLinecap="butt" />
        {total > 0
          ? parts.map((part) => {
              const dash = (part.value / total) * usable;
              const el = (
                <path
                  key={part.key}
                  d="M6 40 A34 34 0 0 1 74 40"
                  fill="none"
                  stroke={part.color}
                  strokeWidth={6}
                  strokeLinecap="butt"
                  strokeDasharray={`${dash} ${length}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash + gap;
              return el;
            })
          : null}
      </svg>
      <figcaption className="flex w-full justify-between" aria-hidden>
        <Count value={wins} tone="text-laurel" label="Wins" />
        <Count value={breakevens} tone="text-muted-foreground" label="Breakeven" />
        <Count value={losses} tone="text-terracotta" label="Losses" />
      </figcaption>
    </figure>
  );
}

export interface ProfitRingProps {
  /** Gross profit and gross loss as positive amounts, in the same unit. */
  readonly grossProfit: number;
  readonly grossLoss: number;
  /** Spoken label with formatted (or masked) amounts; defaults to the raw numbers. */
  readonly label?: string;
  readonly className?: string;
}

/** Ring showing how gross profit and gross loss split the total. */
export function ProfitRing({ grossProfit, grossLoss, label, className }: ProfitRingProps) {
  const total = grossProfit + grossLoss;
  const r = 20;
  const length = 2 * Math.PI * r;
  const gap = total > 0 && grossProfit > 0 && grossLoss > 0 ? 3 : 0;
  const profit = total > 0 ? (grossProfit / total) * (length - gap * 2) : 0;
  const loss = total > 0 ? (grossLoss / total) * (length - gap * 2) : 0;

  return (
    <svg
      viewBox="0 0 56 56"
      className={cn("size-14 -rotate-90", className)}
      role="img"
      aria-label={label ?? `Gross profit ${grossProfit.toFixed(2)}, gross loss ${grossLoss.toFixed(2)}`}
    >
      <circle cx="28" cy="28" r={r} fill="none" stroke={COLOR.track} strokeWidth={6} />
      <circle cx="28" cy="28" r={r} fill="none" stroke={COLOR.win} strokeWidth={6} strokeDasharray={`${profit} ${length}`} />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke={COLOR.loss}
        strokeWidth={6}
        strokeDasharray={`${loss} ${length}`}
        strokeDashoffset={-(profit + gap)}
      />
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
