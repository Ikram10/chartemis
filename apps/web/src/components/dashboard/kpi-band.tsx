import type { ReactNode } from "react";

/**
 * The Dashboard's first row in two tiers (design refresh Phase 2, Ikram 7 Dec 2026): the net figure
 * is the hero band, on the page ground with no card (tier 1); the other four share one panel,
 * divided by hairlines (tier 3), instead of a card each. The hairlines are the panel's own ground
 * showing through 1px gaps, so they hold at every wrap (four across, or two by two).
 */
export function KpiBand({ hero, children }: { hero: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-3 sm:gap-6 xl:grid-cols-[minmax(240px,1fr)_minmax(0,3.6fr)] xl:items-stretch">
      {hero}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-panel bg-border shadow-card lg:grid-cols-4">{children}</div>
    </div>
  );
}
