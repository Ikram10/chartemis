import { TriangleAlert } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";


export interface TagChipProps {
  /** Taxonomy category id, e.g. "setups", "executionWindow", "mistakes". */
  readonly category: string;
  readonly value: string;
  /** Text to show when it differs from the stored value (a model's name). */
  readonly label?: string;
  /** The tag's description from the caller's tag library (the lab passes the fixture template's: `FixtureTagChip`). */
  readonly description?: string;
  readonly className?: string;
}

const base = "type-label inline-flex h-6 items-center rounded-sm bg-raised px-2 whitespace-nowrap text-foreground";

/**
 * A tag. Wherever a tag appears, its playbook description is one hover or one Tab away
 * (design-direction §2.11). Mistake tags are an ochre-tinted chip with a warning icon: a mistake
 * on a 4/5 trade is not a rule break, and crimson is kept for rule breaks. Ochre sits close to
 * gold, so it is only ever shown as a tinted chip with an icon, a form gold never takes.
 */
export function TagChip({ category, value, label, description: saved, className }: TagChipProps) {
  const description = saved;
  const mistake = category === "mistakes";
  const classes = cn(base, mistake && "gap-1.5 bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] text-ochre", className);

  const icon = mistake ? <TriangleAlert aria-hidden strokeWidth={2} className="size-3" /> : null;

  if (!description) {
    return (
      <span className={classes}>
        {icon}
        {label ?? value}
      </span>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger className={cn(classes, "cursor-help outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
        {icon}
        {mistake ? <span className="sr-only">Mistake: </span> : null}
        {label ?? value}
      </TooltipTrigger>
      <TooltipContent>{description}</TooltipContent>
    </Tooltip>
  );
}
