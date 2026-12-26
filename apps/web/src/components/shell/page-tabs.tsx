import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Tabs that change what the page shows are underlined (design plan step 4, Ikram 25 Dec 2026): a
 * Reports tab, Day · Week · Table, a session's Trades · Stats, a model's sections. A filled pill is
 * only for a small switch inside a page.
 */
export const pageTabClass = (active: boolean) =>
  cn(
    "-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md border-b-2 px-3 text-[13px] leading-[18px] outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground aria-expanded:text-foreground",
  );

/** The row the tabs sit on; `actions` stay at its right, over the same rule. */
export function PageTabs({ label, actions, children, ...data }: { label: string; actions?: ReactNode; children: ReactNode } & { readonly [key: `data-${string}`]: string | undefined }) {
  return (
    <div className="flex flex-wrap-reverse items-end justify-between gap-x-4 border-b border-border">
      <nav aria-label={label} className="flex max-w-full flex-wrap" {...data}>
        {children}
      </nav>
      {actions ? <div className="flex flex-wrap items-center gap-2 pb-2">{actions}</div> : null}
    </div>
  );
}
