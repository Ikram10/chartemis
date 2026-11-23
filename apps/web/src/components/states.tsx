import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Bronze line-art column for empty states (design-direction §6): stepped base, fluted shaft,
 * capital and abacus. Drawn on a 96 grid for display at about 96px, with a true 1.5px stroke.
 */
export function ColumnGlyph({ size = 96, className }: { size?: number; className?: string }) {
  const line = { vectorEffect: "non-scaling-stroke" } as const;
  return (
    <svg
      viewBox="0 0 96 96"
      width={size}
      height={size}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("text-bronze", className)}
    >
      {/* abacus and capital */}
      <path {...line} d="M22 10h52v6H22z" />
      <path {...line} d="M27 16c0 5 3 8 7 8h28c4 0 7-3 7-8" />
      <path {...line} d="M32 24h32v4H32z" />
      {/* shaft with entasis and flutes */}
      <path {...line} d="M33 28c-1.5 16-1.5 32 0 48M63 28c1.5 16 1.5 32 0 48" />
      <path {...line} d="M34 31.500h28" />
      <path {...line} d="M39 32c-.8 14-.8 29 0 43M48 32v43M57 32c.8 14 .8 29 0 43" />
      {/* base and steps */}
      <path {...line} d="M30 76h36v4H30z" />
      <path {...line} d="M24 80h48v5H24z" />
      <path {...line} d="M16 85h64v5H16z" />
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
 * Arrow-in-flight loader with the loading slogan (master-plan §3, design-direction §6). The
 * arrow glides across and leaves a fading trail; with reduced motion it rests in the middle.
 * Bronze, not gold: loading is not an action.
 */
export function Loader({ className }: { className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col items-center gap-5 px-6 py-10 text-center", className)}>
      <div className="relative h-6 w-56 overflow-hidden" aria-hidden>
        <svg
          viewBox="0 0 120 24"
          className="arrow-flight absolute top-0 left-0 h-6 w-[120px] text-bronze"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M34 12h78" />
          <path d="M112 12l-10-6M112 12l-10 6" />
          <path d="M34 12l-6-5M34 12l-6 5M42 12l-6-5M42 12l-6 5" />
          <path d="M4 12h18" opacity="0.35" />
        </svg>
      </div>
      <p className="type-body text-muted-foreground">Patience in the hunt. Precision in the strike.</p>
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
          <Skeleton className="h-4 w-full max-w-40" />
          <Skeleton className="ml-auto h-4 w-12" />
        </div>
      ))}
    </div>
  );
}
