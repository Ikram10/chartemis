import "server-only";
import type { Route } from "next";
import { unstable_rethrow } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import Link from "@/components/ui/link";
import { formatR } from "@/lib/format";
import { loadMovedStops } from "@/lib/trades/moved-stops";
import { movedStopsShare } from "@/lib/trades/moved-stops-share";

/**
 * Beside figures in R (readiness plan 4.5): how many of these trades have an unconfirmed stop that looks
 * moved, and how much R they carry. It says "in view", since some reports leave trades out of their figures (discretionary ones, Q140). The figures stay as they are; Check stops is where you decide. Pass
 * only a page's own trades. Reads nothing when none of them has an unconfirmed stop.
 */
export async function MovedStopsLine({ pathname, trades }: { pathname: string; trades: readonly { readonly id: string; readonly r: number | null; readonly unconfirmed: boolean }[] }) {
  const open = trades.filter((t) => t.unconfirmed);
  if (!open.length) return null;
  let read: Awaited<ReturnType<typeof loadMovedStops>>;
  try {
    read = await loadMovedStops(pathname);
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
  const share = movedStopsShare(open, new Set(read.rows.map((r) => r.id)));
  if (!share) return null;
  const one = share.trades === 1;
  return (
    <p role="status" className="type-label flex flex-wrap items-center gap-x-1.5 text-foreground">
      <TriangleAlert aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" />
      <span>
        {share.trades} {one ? "trade in view has a stop that looks" : "trades in view have stops that look"} moved, carrying <span className="tabular-nums">{formatR(share.r)}</span>{one ? "" : " in total"}.
        {read.unconfirmedChecked < read.unconfirmed ? ` Only your newest ${read.unconfirmedChecked.toLocaleString("en-GB")} unconfirmed stops were checked.` : ""}
      </span>
      <Link href={"/trades/stops" as Route} className="rounded-sm underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
        Check stops
      </Link>
    </p>
  );
}
