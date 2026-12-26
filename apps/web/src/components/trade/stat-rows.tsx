import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { formatPrice } from "./price-format";

/** The trade page's stat parts, shared by the lab (`StatsTab`) and the real page (`LiveTradePage`). */

export function Row({ label, children, alignStart = false, className }: { label: string; children: ReactNode; alignStart?: boolean; className?: string }) {
  return (
    <div className={cn("grid grid-cols-[164px_1fr] gap-3 py-1.5", alignStart ? "items-start" : "items-center", className)}>
      {/* Lined up with the inputs under their 12px labels when a form is open. */}
      <dt className={cn("type-label text-muted-foreground", alignStart && "pt-8")}>{label}</dt>
      <dd className="type-body min-w-0 tabular-nums">{children}</dd>
    </div>
  );
}

export const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono text-[13px] tabular-nums">{children}</span>;

/** A read-only price + lots field, the shape of TradeZella's Profit target / Stop loss inputs. */
export function LevelField({ label, price, lots, flag }: { label: string; price: number | null; lots: string; flag?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="type-label text-muted-foreground">{label}</p>
      <div className="grid grid-cols-[1fr_88px] gap-2">
        <div className={cn("flex h-9 items-center rounded-md border bg-surface px-3", flag ? "border-ochre" : "border-input")}>
          {price === null ? <span className="type-label text-muted-foreground">Not set</span> : <Mono>{formatPrice(price)}</Mono>}
        </div>
        <div className="flex h-9 items-center justify-end rounded-md border border-input bg-surface px-3">
          <Mono>{lots}</Mono>
        </div>
      </div>
      {flag}
    </div>
  );
}

