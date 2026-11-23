/**
 * Shared chart style (design-direction §5.4): 2px lines, gold cumulative line with a fading
 * area, 4px rounded bar ends with 2px gaps, grid at 6% opacity, crosshair + tooltip on every
 * chart. Colours are CSS variables only, so charts follow the theme without re-rendering.
 */
export const chartTheme = {
  line: { strokeWidth: 2 },
  colors: {
    cumulative: "var(--color-primary)",
    win: "var(--color-laurel)",
    loss: "var(--color-terracotta)",
    info: "var(--color-moonlight)",
    grid: "var(--chart-grid)",
    axis: "var(--chart-axis)",
    cursor: "var(--chart-cursor)",
    surface: "var(--color-surface)",
  },
  area: { topOpacity: 0.28, bottomOpacity: 0 },
  bar: { radius: 4, gap: 2 },
  axis: { fontSize: 11, tickMargin: 8 },
  grid: { strokeDasharray: undefined as string | undefined },
  drawInMs: 500,
  margin: { top: 8, right: 8, bottom: 0, left: 0 },
} as const;
