import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Chartemis mark: a crescent moon pierced by a gold arrow (design-direction §6).
 * The crescent takes the text colour; the arrow is gold. Drawn on a 64 grid with strokes
 * heavy enough to stay clean at 16px.
 */
export function LogoMark({ size = 32, className, title }: { size?: number; className?: string; title?: string }) {
  const maskId = useId();
  const small = size <= 20;

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn("shrink-0 text-foreground", className)}
    >
      <defs>
        <mask id={maskId}>
          <rect width="64" height="64" fill="white" />
          <circle cx="40" cy="25" r="18" fill="black" />
        </mask>
      </defs>
      {/* crescent */}
      <circle cx="29" cy="35" r="21" fill="currentColor" mask={`url(#${maskId})`} />
      {/* arrow: shaft, head, and fletching (dropped at small sizes) */}
      <g
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth={small ? 5 : 3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 52 L53 11" />
        <path d="M53 11 L41.5 12.5 M53 11 L51.5 22.5" />
        {small ? null : <path d="M12 52 L11 44 M12 52 L20 53 M18 46 L17 39 M18 46 L25 47" />}
      </g>
    </svg>
  );
}

/** Mark + wordmark, as used in the top bar and on sign-in. */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span className="type-wordmark">Chartemis</span>
    </span>
  );
}
