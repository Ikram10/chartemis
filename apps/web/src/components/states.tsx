import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Bronze line-art column for empty states (design-direction §6). Drawn on a 24 grid, 1.5 stroke. */
export function ColumnGlyph({ size = 72, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      className={cn("text-bronze", className)}
    >
      <path d="M5 4h14M6.5 4v2.5h11V4M4 21h16M6 21v-2h12v2" />
      <path d="M8 6.5V19M12 6.5V19M16 6.5V19" />
    </svg>
  );
}

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  /** One slogan line, in Cinzel. Which slogan belongs here is still to be decided. */
  readonly slogan?: string;
  /** The single action that fixes the emptiness. */
  readonly action?: ReactNode;
  readonly className?: string;
}

export function EmptyState({ title, description, slogan, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-4 px-6 py-10 text-center", className)}>
      <ColumnGlyph />
      <div className="flex max-w-sm flex-col gap-1">
        <p className="type-card-title">{title}</p>
        <p className="type-body text-muted-foreground">{description}</p>
      </div>
      {slogan ? <p className="type-section-title text-bronze">{slogan}</p> : null}
      {action}
    </div>
  );
}

/**
 * Arrow-in-flight loader with the loading slogan (master-plan §3). The arrow glides across
 * its track; with reduced motion it rests in the middle.
 */
export function Loader({ className }: { className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col items-center gap-4 px-6 py-10 text-center", className)}>
      <div className="relative h-4 w-40 overflow-hidden" aria-hidden>
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
        <svg
          viewBox="0 0 48 16"
          className="arrow-flight absolute top-0 h-4 w-12 text-primary"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 8h38M42 8l-6-4M42 8l-6 4M4 8l-3-3M4 8l-3 3M9 8l-3-3M9 8l-3 3" />
        </svg>
      </div>
      <p className="type-label text-muted-foreground">Patience in the hunt. Precision in the strike.</p>
      <span className="sr-only">Loading</span>
    </div>
  );
}

/** Skeletons shaped like the content they stand in for (design-direction §5.5). */
export function StatWidgetSkeleton() {
  return (
    <div className="card-surface flex flex-col gap-2 p-5" aria-hidden>
      <Skeleton className="h-[18px] w-20" />
      <Skeleton className="h-[38px] w-32" />
      <Skeleton className="h-[18px] w-16" />
    </div>
  );
}

export function TableRowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid h-10 grid-cols-[80px_90px_1fr_70px] items-center gap-4 border-b border-border">
          <Skeleton className="h-4 w-14" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="ml-auto h-4 w-12" />
        </div>
      ))}
    </div>
  );
}
