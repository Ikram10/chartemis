import { Info } from "lucide-react";
import { useId } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * The (i) button with a plain-language explanation behind it (ux-review U3): explanations live
 * here, not as paragraphs on the page. Keyboard reachable; the label names what it explains.
 */
export function InfoTip({ label, text }: { label: string; text: string }) {
  // The tooltip renders in a portal only while open, so the text is also kept in the page for
  // screen readers (V1.1 P0-5 ux-review): the (i) is how its explanation is heard.
  const id = useId();
  return (
    <Tooltip>
      <span id={id} className="sr-only">
        {text}
      </span>
      <TooltipTrigger
        aria-label={label}
        aria-describedby={id}
        className="inline-flex shrink-0 rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info aria-hidden strokeWidth={1.5} className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{text}</TooltipContent>
    </Tooltip>
  );
}
