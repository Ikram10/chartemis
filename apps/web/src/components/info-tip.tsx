"use client";

import { Info } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * The (i) button with a plain-language explanation behind it (ux-review U3): explanations live
 * here, not as paragraphs on the page. Keyboard reachable, 24×24px minimum touch target, and
 * supports hover, focus, and tap/click disclosure with a single screen-reader announcement.
 */
export function InfoTip({
  label,
  text,
  icon,
  className,
  contentClassName,
  inPage = true,
}: {
  label: string;
  text: string;
  icon?: ReactNode;
  className?: string;
  contentClassName?: string;
  /** Keep the text in the page for screen readers (V1.1 P0-5). Off only where the label sits in a
   * figure's text (stat cards, Overview rows), which then describe the trigger while open. */
  inPage?: boolean;
}) {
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
      {/* The tooltip renders in a portal only while open, so the text is also kept in the page for
          screen readers (V1.1 P0-5 ux-review): the (i) is how its explanation is heard. */}
      {inPage ? (
        <span id={id} className="sr-only">
          {text}
        </span>
      ) : null}
      <TooltipTrigger
        closeOnClick={false}
        aria-label={label}
        aria-describedby={inPage || open ? id : undefined}
        onClick={handleClick}
        className={cn(
          "[--tap-spill:0px] inline-flex size-6 -m-[5px] shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        {icon ?? <Info aria-hidden strokeWidth={1.5} className="size-3.5" />}
      </TooltipTrigger>
      <TooltipContent
        id={inPage ? undefined : id}
        role="tooltip"
        collisionPadding={{ top: 64, right: 12, bottom: 12, left: 12 }}
        className={cn("max-w-72", contentClassName)}
      >
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
