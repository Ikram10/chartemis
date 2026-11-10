import { useId } from "react";

/** Crescent moon (Artemis) crossed by an arrow. Original mark. */
export function LogoMark({ className = "" }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <mask id={id}>
          <rect width="64" height="64" fill="white" />
          <circle cx="41" cy="25" r="17" fill="black" />
        </mask>
      </defs>
      <circle cx="30" cy="34" r="20" fill="#c7d2fe" mask={`url(#${id})`} />
      <path d="M16 50L50 16" stroke="#818cf8" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M50 16l-10 1.5M50 16l-1.5 10" stroke="#818cf8" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark className="h-full w-auto" />
      <span className="text-lg font-semibold tracking-tight">Chartemis</span>
    </div>
  );
}
