import type { Route } from "next";
import Link from "@/components/ui/link";
import type { NoRWinners } from "@/lib/trades/moved-stop-rows";

/** How many winners have no R and why (premium plan D4): they are left out of every figure in R. */
export function NoRWinnersLine({ n, stopsHref = "/trades/stops#no-stop" }: { n: NoRWinners; stopsHref?: string }) {
  const why = [
    n.needStop ? `${n.needStop} with no usable stop` : null,
    n.noRate ? `${n.noRate} with no pip value in the account's currency` : null,
  ].filter(Boolean);
  return (
    <p className="type-label text-muted-foreground">
      {n.total} winning {n.total === 1 ? "trade has" : "trades have"} no R, so {n.total === 1 ? "it is" : "they are"} left out of figures in R: {why.join(", ")}.
      {n.needStop ? (
        <>
          {" "}
          <Link href={stopsHref as Route} className="pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center text-foreground underline underline-offset-2 hover:no-underline">
            Type initial stops
          </Link>
        </>
      ) : null}
    </p>
  );
}
