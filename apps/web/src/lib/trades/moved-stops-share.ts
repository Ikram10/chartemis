/** What the trades whose stop looks moved put into a figure in R (readiness plan 4.5). Nothing is left out or replaced. */
export interface MovedStopsShare {
  readonly trades: number;
  /** Their net R, summed as every figure in R does. */
  readonly r: number;
}

/** Of the trades a page shows, those Check stops asks about, and the net R they carry; null with none. */
export function movedStopsShare(shown: readonly { readonly id: string; readonly r: number | null }[], movedIds: ReadonlySet<string>): MovedStopsShare | null {
  const moved = shown.filter((t): t is { id: string; r: number } => t.r !== null && movedIds.has(t.id));
  return moved.length ? { trades: moved.length, r: moved.reduce((s, t) => s + t.r, 0) } : null;
}
