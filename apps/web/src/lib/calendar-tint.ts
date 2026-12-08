/**
 * Calendar cells are tinted by the size of the day (design refresh Phase 3, Ikram 8 Dec 2026):
 * the month's biggest day by |R| gets the full tint, smaller days less, never under the floor
 * so a small day still reads as traded. Text on a tinted cell is ink, which keeps 4.5:1 up to
 * the ceiling (contrast.test.ts).
 */
export const CALENDAR_TINT = { min: 0.16, max: 0.4 } as const;

/**
 * The scale never runs below 2R, so a quiet month (or one traded day) doesn't paint a small
 * day at the full tint.
 */
export const CALENDAR_SCALE_FLOOR_R = 2;

/** Tint share (0–1) for a day of `r` when the month's largest day is `maxAbs` (both in R). */
export function calendarTint(r: number, maxAbs: number): number {
  if (!(maxAbs > 0) || !Number.isFinite(r)) return CALENDAR_TINT.min;
  const share = Math.min(1, Math.abs(r) / maxAbs);
  return CALENDAR_TINT.min + (CALENDAR_TINT.max - CALENDAR_TINT.min) * share;
}
