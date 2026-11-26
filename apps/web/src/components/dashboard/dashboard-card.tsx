import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { cn } from "@/lib/utils";

export interface DashboardCardProps {
  /** Becomes the heading id, so `pnpm screens` saves the card as its own image. */
  readonly id: string;
  readonly title: string;
  /** Plain-language definition behind the (i) button. */
  readonly definition?: string;
  /** The (i) button's name when the title carries more than the card's name (a date, for example). */
  readonly definitionLabel?: string;
  /** Right side of the card header (tabs, month controls, "View more"). */
  readonly aside?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

/** One Dashboard widget: surface elevation, no border (design-direction §1), title with (i). */
export function DashboardCard({ id, title, definition, definitionLabel, aside, children, className }: DashboardCardProps) {
  return (
    <section aria-labelledby={id} className={cn("card-surface flex min-w-0 flex-col gap-4 p-5", className)}>
      <header className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 id={id} className="type-card-title">
            {title}
          </h2>
          {definition ? <InfoTip label={definitionLabel ?? `What is ${title}?`} text={definition} /> : null}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}
