import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The mark of an automatic insight (V1.1 P1-1, Ikram 5 Dec 2026): a plain lightbulb in place of the
 * owl glyph, since mythos is cut to the logo and the A+ marker. Moonlight (info) unless the caller
 * tones it (a "watch" insight is ochre).
 */
export function InsightMark({ size = 16, className }: { size?: number; className?: string }) {
  return <Lightbulb aria-hidden strokeWidth={1.5} width={size} height={size} className={cn("shrink-0 text-moonlight", className)} />;
}
