"use client";

import { RATING_SCALE } from "@chartemis/core";
import { useEffect, useRef } from "react";
import { LaurelGlyph } from "@/components/glyphs/glyphs";

/**
 * The A+ laurel (Q17). With `celebrateId` it gives one brief gold shimmer (design-direction §6),
 * once per trade in a browser session, so returning to a tab does not replay it.
 */
export function APlusLaurel({ size = 16, celebrateId }: { size?: number; celebrateId?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!celebrateId) return;
    const key = `chartemis:a-plus-shimmer:${celebrateId}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
      ref.current?.classList.add("laurel-shimmer");
    } catch {
      // Storage can be unavailable; the laurel simply stays still.
    }
  }, [celebrateId]);
  return (
    <span ref={ref} className="inline-flex shrink-0 text-bronze">
      <LaurelGlyph size={size} title={RATING_SCALE["a-plus-execution"]} />
    </span>
  );
}
