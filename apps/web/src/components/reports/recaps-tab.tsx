import { Check, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { RepRecapSummary } from "@/lib/reports/recaps";

/**
 * Monthly recaps (design-direction §2.8), computed from the trades (no AI). The week has one page,
 * the Weekly review (design plan step 6, Ikram 25 Dec 2026).
 */
export function RecapsTab({ recaps: list, reviewHref }: { recaps: readonly RepRecapSummary[]; /** Where the Weekly review is. */ reviewHref: string }) {
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="recap-list" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="recap-list" className="sr-only">
          Recaps
        </h2>
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead className="type-micro text-muted-foreground">Month</TableHead>
              <TableHead className="type-micro text-muted-foreground">Created</TableHead>
              <TableHead className="type-micro text-muted-foreground">Account</TableHead>
              <TableHead className="type-micro text-muted-foreground">Date range</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Trades</TableHead>
              <TableHead className="type-micro text-muted-foreground">Status</TableHead>
              <TableHead className="type-micro text-muted-foreground">Viewed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length ? null : (
              <TableRow>
                <TableCell colSpan={7} className="type-label py-6 text-muted-foreground">
                  No recaps yet. A recap arrives once a month with trades has ended.
                </TableCell>
              </TableRow>
            )}
            {list.map((r) => (
              <TableRow key={r.id} className="h-11">
                <TableCell>
                  <Link
                    href={r.href as Route}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                      r.viewed ? "font-medium" : "font-semibold",
                    )}
                  >
                    {r.label}
                    <ChevronRight aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" />
                  </Link>
                  {r.sample ? <span className="type-micro ml-2 rounded-sm bg-raised px-1.5 text-muted-foreground">Sample</span> : null}
                </TableCell>
                <TableCell className="tabular-nums">{r.created}</TableCell>
                <TableCell>{r.accountLabel}</TableCell>
                <TableCell className="tabular-nums">{r.rangeLabel}</TableCell>
                <TableCell className="text-right tabular-nums">{r.trades}</TableCell>
                <TableCell>{r.sample ? "Month not finished" : "Complete"}</TableCell>
                <TableCell>
                  {r.viewed ? (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Check aria-hidden strokeWidth={1.5} className="size-4" /> Viewed
                    </span>
                  ) : (
                    <span className="type-micro rounded-sm bg-[color-mix(in_srgb,var(--color-moonlight)_var(--tint-strength),transparent)] px-1.5 py-0.5 text-moonlight">New</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <p className="type-label text-muted-foreground">
        For one week, see your{" "}
        <Link href={reviewHref as Route} className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Weekly review
        </Link>
        .
      </p>
    </div>
  );
}
