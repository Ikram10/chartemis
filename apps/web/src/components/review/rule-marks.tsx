import { X } from "lucide-react";
import type { RuleMark } from "@/lib/review/week";
import { cn } from "@/lib/utils";

/** One mark per graded trade, in order: a dot when the rule was kept, an ochre cross when missed. */
export function RuleMarks({ marks, className }: { marks: readonly RuleMark[]; className?: string }) {
  if (!marks.length) return null;
  const kept = marks.filter((m) => m === "met").length;
  return (
    <span role="img" aria-label={`Kept ${kept} of ${marks.length}`} className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {marks.map((m, i) =>
        m === "met" ? <span key={i} aria-hidden className="size-2 rounded-full bg-foreground/70" /> : <X key={i} aria-hidden strokeWidth={2.5} className="size-3 text-ochre" />,
      )}
    </span>
  );
}
