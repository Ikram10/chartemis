"use client";

import { useId, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * The one "Low sample" pill of a card (V1.1 P0-5): in its header, not on every row or figure. Rows
 * and figures under the threshold stay greyed with their trade count; the pill says why.
 * Supports hover, keyboard focus, and tap-to-pin disclosure on touch devices (matching InfoTip).
 */
export function LowSamplePill({ text }: { text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);

  const handleOpenChange = (next: boolean, details: { reason?: string }) => {
    // Keep the tip open after a tap/click even if the pointer leaves the trigger.
    if (!next && pinned && details.reason === "trigger-hover") return;
    setOpen(next);
    if (!next) setPinned(false);
  };

  const handleClick = () => {
    if (pinned) {
      setPinned(false);
      setOpen(false);
    } else {
      setPinned(true);
      setOpen(true);
    }
  };

  return (
    <Tooltip open={open} onOpenChange={handleOpenChange}>
      <span id={id} className="sr-only">
        {text}
      </span>
      <TooltipTrigger
        closeOnClick={false}
        aria-describedby={id}
        onClick={handleClick}
        className="type-micro inline-flex min-h-6 cursor-help items-center whitespace-nowrap rounded-sm border border-[var(--control-border)] bg-raised px-1.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-8 max-sm:px-2"
      >
        Low sample
      </TooltipTrigger>
      <TooltipContent
        role="tooltip"
        collisionPadding={{ top: 64, right: 12, bottom: 12, left: 12 }}
        className="max-w-72"
      >
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
