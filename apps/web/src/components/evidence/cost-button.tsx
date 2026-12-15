"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useTransition, type ReactNode } from "react";
import { evidenceParam, type EvidenceRef } from "@/lib/evidence/evidence";
import { cn } from "@/lib/utils";

/**
 * Cost figures that open their evidence (N05). A page that can show the Evidence sheet wraps its
 * figures in `EvidenceLinks`; outside one, `CostButton` renders the figure as before.
 */
interface EvidenceLinksValue {
  /** Mistakes tag ids by value (the `tag=` filter's ids), so a mistake figure can name its tag. */
  readonly mistakeIds: Readonly<Record<string, string>>;
}

const Ctx = createContext<EvidenceLinksValue | null>(null);

export function EvidenceLinks({ mistakeIds = {}, children }: { mistakeIds?: Readonly<Record<string, string>>; children: ReactNode }) {
  return <Ctx.Provider value={{ mistakeIds }}>{children}</Ctx.Provider>;
}

/** The URL with `evidence` set (or cleared with null); every other param kept. */
export function withEvidence(pathname: string, search: string, param: string | null): string {
  const p = new URLSearchParams(search);
  if (param === null) p.delete("evidence");
  else p.set("evidence", param);
  const q = p.toString();
  return q ? `${pathname}?${q}` : pathname;
}

/** The figure's selector, so the sheet hands focus back to it on close. */
export const costButtonSelector = (param: string) => `[data-evidence="${typeof CSS !== "undefined" ? CSS.escape(param) : param}"]`;

export type CostTarget = { readonly kind: "rule"; readonly id: string } | { readonly kind: "mistake"; readonly value: string };

/**
 * A cost figure as a button that opens its Evidence sheet: the sheet's state is in the URL
 * (`evidence=`), replaced rather than pushed, so Back from a trade opened in it reopens it.
 */
export function CostButton({ target, name, children, className }: { target: CostTarget; /** "Entry inside the window", the rule or mistake the figure is for. */ name: string; children: ReactNode; className?: string }) {
  const links = useContext(Ctx);
  const ref: EvidenceRef | null = !links ? null : target.kind === "rule" ? { kind: "rule", id: target.id } : links.mistakeIds[target.value] ? { kind: "tag", id: links.mistakeIds[target.value]! } : null;
  // Outside `EvidenceLinks` (or a mistake with no tag id) the figure stays as it was, with no router needed.
  if (!ref) return <>{children}</>;
  return (
    <OpenButton param={evidenceParam(ref)} name={name} className={className}>
      {children}
    </OpenButton>
  );
}

function OpenButton({ param, name, children, className }: { param: string; name: string; children: ReactNode; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-busy={pending || undefined}
      data-evidence={param}
      onClick={() => start(() => router.replace(withEvidence(pathname, window.location.search, param) as never, { scroll: false }))}
      className={cn(
        "relative -mx-1 inline-flex cursor-pointer flex-col items-end rounded-sm px-1 text-right underline decoration-muted-foreground/50 underline-offset-4 before:absolute before:-inset-y-3 before:-inset-x-1 before:content-[''] md:before:hidden outline-none hover:bg-raised hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring",
        pending && "opacity-70",
        className,
      )}
    >
      {children}
      <span className="sr-only">: evidence for {name}</span>
      {pending ? (
        <span className="sr-only" role="status">
          Opening the evidence
        </span>
      ) : null}
    </button>
  );
}
