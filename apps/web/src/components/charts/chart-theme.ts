/**
 * Shared chart style (design-direction §5.4): 2px lines, the brass cumulative "hunt line" (2.5px, both themes; design
 * refresh, Ikram 7 Dec 2026) with a fading
 * area, 4px rounded bar ends with 2px gaps, grid at 6% opacity, crosshair + tooltip on every
 * chart. Colours are CSS variables only, so charts follow the theme without re-rendering.
 */
export const chartTheme = {
  line: { strokeWidth: 2 },
  /** The cumulative R curve, the brand line: a touch heavier than other series. */
  huntLine: { strokeWidth: 2.5 },
  colors: {
    cumulative: "var(--ct-brass)",
    win: "var(--color-laurel)",
    loss: "var(--color-terracotta)",
    info: "var(--color-moonlight)",
    /** The account balance line: ink, so the brass hunt line stays the only accent line (design refresh, 7 Dec 2026). */
    balance: "var(--color-foreground)",
    grid: "var(--chart-grid)",
    axis: "var(--chart-axis)",
    cursor: "var(--chart-cursor)",
    surface: "var(--color-surface)",
  },
  area: { topOpacity: 0.28, bottomOpacity: 0 },
  /** `dailyRadius`: the daily net bars, slimmer ends so the best and worst labels sit close (design refresh Phase 3). */
  bar: { radius: 4, dailyRadius: 3, gap: 2 },
  axis: { fontSize: 11, tickMargin: 8 },
  grid: { strokeDasharray: undefined as string | undefined },
  margin: { top: 8, right: 8, bottom: 0, left: 0 },
} as const;

/**
 * Y axis for an R series: always includes zero, ends on whole gridlines, and keeps every grid
 * step the same size: 1R up to a 4R range, then the smallest of 2, 5, 10, 20, 50, 100R… that
 * keeps the axis to about six steps, so a 0–160R range reads 0, 50, 100, 150, 200 rather than
 * eighty labels (premium plan L4, 17 Dec 2026).
 */
export function rAxis(values: readonly number[]): { domain: [number, number]; ticks: number[] } {
  return evenAxis(values, rStep);
}

/** The R grid step for a range: whole R only; past 4R at most five steps of span, so six or seven gridlines once snapped. */
export function rStep(span: number): number {
  if (!(span > 4)) return 1;
  for (let power = 1; ; power *= 10) {
    for (const m of [2, 5, 10]) {
      // A step counts the span it covers once both ends snap outward, so test the snapped span.
      const step = m * power;
      if (span / step <= 5 + 1e-9) return step;
    }
  }
}

/**
 * Y axis for any unit ($, %, pips): zero included, whole gridlines, at most about six steps
 * of 1, 2 or 5 × 10ⁿ. `includeZero: false` is for levels such as an account balance.
 */
export function niceAxis(
  values: readonly number[],
  { includeZero = true }: { includeZero?: boolean } = {},
): { domain: [number, number]; ticks: number[] } {
  return evenAxis(
    values,
    (span) => {
      const raw = span / 5 || 1;
      const power = 10 ** Math.floor(Math.log10(raw));
      return ([1, 2, 5, 10].find((m) => m * power >= raw) ?? 10) * power;
    },
    includeZero,
  );
}

function evenAxis(
  values: readonly number[],
  stepFor: (span: number) => number,
  includeZero = true,
): { domain: [number, number]; ticks: number[] } {
  const lo = values.length || includeZero ? (includeZero ? Math.min(0, ...values) : Math.min(...values)) : 0;
  const hi = values.length || includeZero ? (includeZero ? Math.max(0, ...values) : Math.max(...values)) : 0;
  const step = stepFor(hi - lo);
  // `|| 0` turns −0 into 0.
  const min = step * Math.floor(lo / step + 1e-9) || 0;
  const max = step * Math.ceil(hi / step - 1e-9) || 0;
  const ticks: number[] = [];
  for (let i = 0; min + i * step <= max + step / 1e6; i++) ticks.push(Number((min + i * step).toPrecision(12)) || 0);
  return { domain: [min, max], ticks };
}

/** Gap between two ticks of an axis (1 when there is only one tick). */
export const stepOf = (ticks: readonly number[]) => (ticks.length > 1 ? Math.abs(ticks[1]! - ticks[0]!) : 1);
