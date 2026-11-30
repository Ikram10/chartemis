"use client";

import type { Insight, InsightTone } from "@chartemis/core";
import { OwlGlyph } from "@/components/glyphs/glyphs";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { insightLabel, insightSentence } from "@/lib/insights/copy";
import { useViewMode } from "@/lib/view-mode";
import { cn } from "cn";

/** Tone → token colour (never gold). A word goes with the colour, so it never carries meaning alone. */
const TONE: Record<InsightTone, { className: string; word: string }> = {
  warning: { className: "text-ochre", word: "Watch" },
  positive: { className: "text-laurel", word: "Good" },
  info: { className: "text-moonlight", word: "Note" },
};

/** Automatic insights (Phase 5E), each with the owl, its name, a tone word and one plain sentence. */
export function InsightList({ insights, empty = "No insights." }: { insights: readonly Insight[]; empty?: string }) {
  const privacy = useViewMode((s) => s.mode) === "privacy";
  if (!insights.length) return <p className="type-body text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {insights.map((i, n) => {
        const tone = TONE[i.tone];
        return (
          <li key={`${i.key}-${i.tradeId ?? i.day}-${n}`} className="flex gap-2">
            <OwlGlyph size={16} aria-hidden className={cn("mt-0.5 shrink-0", tone.className)} />
            <div className="flex flex-col gap-0.5">
              <p className="type-body font-medium">
                {insightLabel(i.key)} <span className={cn("type-label", tone.className)}>· {tone.word}</span>
                {i.level === "day" ? <span className="type-label text-muted-foreground"> · the day</span> : null}
              </p>
              <p className="type-label text-muted-foreground">{insightSentence(i, { privacy })}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** A day card's insights: the owl with a count, opening the day's list (its own and its trades'). Nothing with none. */
export function DayInsightsButton({ insights, dayLabel }: { insights: readonly Insight[]; dayLabel: string }) {
  if (!insights.length) return null;
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="sm" aria-label={`Insights for ${dayLabel}: ${insights.length}`} />}>
        <OwlGlyph size={16} aria-hidden className="text-bronze" />
        <span className="tabular-nums">{insights.length}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-4">
        <p className="type-label text-muted-foreground">Insights · {dayLabel}</p>
        <InsightList insights={insights} />
      </PopoverContent>
    </Popover>
  );
}

/** The trade header's Insights button: the owl with a count, opening the list. */
export function InsightsPopover({ insights, defaultOpen = false }: { insights: readonly Insight[]; defaultOpen?: boolean }) {
  const n = insights.length;
  return (
    <Popover defaultOpen={defaultOpen}>
      <PopoverTrigger render={<Button variant="ghost" aria-label={`Insights for this trade: ${n}`} />}>
        <OwlGlyph size={18} aria-hidden className="text-bronze" />
        <span className="tabular-nums">{n}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-4">
        <p className="type-label text-muted-foreground">Insights · computed from your fills, never stored</p>
        <InsightList insights={insights} empty="No insights for this trade." />
      </PopoverContent>
    </Popover>
  );
}
