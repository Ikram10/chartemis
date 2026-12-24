"use client";

import type { ReactNode } from "react";
import { InsightMark } from "@/components/insights/insight-mark";
import type { Insight, InsightTone } from "@chartemis/core";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { insightLabel, insightSentence } from "@/lib/insights/copy";
import { useViewMode } from "@/lib/view-mode";
import { cn } from "@/lib/utils";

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
            <InsightMark size={16} className={cn("mt-0.5 shrink-0", tone.className)} />
            <div className="flex flex-col gap-0.5">
              <p className="type-body font-medium">
                {insightLabel(i.key)} <span className={cn("type-label", i.tone === "warning" ? "text-foreground" : tone.className)}>· {tone.word}</span>
              </p>
              <p className="type-label text-muted-foreground">{insightSentence(i, { privacy })}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A day card's insights: the owl opens the day's list (its own and its trades'). The button leads
 * with the warnings ("1 to watch", ochre) so a warning never hides among good days; with none, the
 * total is muted. Nothing with no insights.
 */
export function DayInsightsButton({
  insights,
  dayLabel,
  premium = false,
}: {
  insights: readonly Insight[];
  dayLabel: string;
  /** Opt-in S2B premium Trades Day styling: >=44x44px touch targets on mobile/coarse pointers. */
  premium?: boolean;
}) {
  if (!insights.length) return null;
  const watch = insights.filter((i) => i.tone === "warning").length;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            data-day-insights={premium ? "s2b" : undefined}
            className={cn(premium && "max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11")}
            aria-label={`Insights for ${dayLabel}: ${insights.length}${watch ? `, ${watch} to watch` : ""}`}
          />
        }
      >
        <InsightMark size={16} className={watch ? "text-ochre" : "text-bronze"} />
        {watch ? <span className="tabular-nums text-foreground">{watch} to watch</span> : <span className="tabular-nums text-muted-foreground">{insights.length}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] p-4">
        <p className="type-label text-muted-foreground">Insights · {dayLabel}</p>
        <InsightList insights={insights} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * The trade header's Insights button. Like a day card's, it leads with the warnings ("Insights · 1 to
 * watch", ochre) across the trade's and its day's insights, so a warning never looks like a note;
 * with none, the total is muted. The list shows the trade's, then its day's under their own heading.
 * Not worked out yet (`null`): no count, and the panel says `pending`.
 */
export function InsightsPopover({ insights: known, defaultOpen = false, pending, action, onOpen }: { insights: readonly Insight[] | null; defaultOpen?: boolean; pending?: string; action?: ReactNode; onOpen?: () => void }) {
  const insights = known ?? [];
  const own = insights.filter((i) => i.level === "trade");
  const day = insights.filter((i) => i.level === "day");
  const watch = insights.filter((i) => i.tone === "warning").length;
  const count = watch ? `${watch} to watch` : String(insights.length);
  return (
    <Popover defaultOpen={defaultOpen} onOpenChange={(open) => open && onOpen?.()}>
      <PopoverTrigger render={<Button variant="ghost" aria-label={known ? `Insights ${count}: ${own.length} on this trade, ${day.length} on the day` : "Insights"} />}>
        <InsightMark size={18} className={watch ? "text-ochre" : "text-bronze"} />
        Insights {known ? <span className={cn("tabular-nums", watch ? "text-foreground" : "text-muted-foreground")}>{count}</span> : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1rem))] gap-3 p-4">
        <p className="type-label text-muted-foreground">Insights · from your fills</p>
        <div role="status">{known ? <InsightList insights={own} empty="None on this trade." /> : <p className="type-body text-muted-foreground">{pending}</p>}</div>
        {action}
        {day.length ? (
          <>
            <p className="type-label border-t border-border pt-3 text-muted-foreground">On the day</p>
            <InsightList insights={day} />
          </>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
