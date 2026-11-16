import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Chartemis mark: a crescent moon pierced by a gold arrow (design-direction §6).
 * The crescent takes the text colour; the arrow is gold. A gap is cut in the crescent along
 * the shaft, so the arrow never sits directly on the moon and stays legible in both themes.
 * Below 48px the fletching is dropped and the strokes thicken so it stays clean at 16px.
 */
export function LogoMark({ size = 32, className, title }: { size?: number; className?: string; title?: string }) {
  const maskId = useId();
  const tiny = size <= 20;
  const small = size < 48;
  const shaft = tiny ? 5 : small ? 4 : 3;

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
          {/* the bite that makes the crescent */}
          <circle cx="37" cy="27" r="19.5" fill="black" />
          {/* a clear channel either side of the shaft */}
          <path d="M10 54 L54 10" stroke="black" strokeWidth={shaft + 3} strokeLinecap="round" />
        </mask>
      </defs>
      <circle cx="28" cy="36" r="22" fill="currentColor" mask={`url(#${maskId})`} />
      <g fill="none" stroke="var(--color-primary)" strokeWidth={shaft} strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 54 L54 10" />
        <path d="M54 10 L42 11.5 M54 10 L52.5 22" />
        {/* two pairs of vanes set back along the shaft; nothing meets at the nock */}
        {small ? null : <path d="M15 49h-5M15 49v5M19.500 44.500h-5M19.500 44.500v5" />}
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
