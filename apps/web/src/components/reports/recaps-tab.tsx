"use client";

import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SegmentedControl } from "@/components/segmented-control";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { recaps } from "@/lab/reports-data";

type Pill = "all" | "weekly" | "monthly";

/**
 * Recaps & Insights (design-direction §2.8, `c8b0c57b`): pills and a table of recaps. Chartemis
 * computes Weekly and Monthly Recaps from the trades (no AI); no First Import Analysis in V1
 * (Ikram, 19 Nov 2026).
 */
export function RecapsTab() {
  const [pill, setPill] = useState<Pill>("all");
  const list = recaps().filter((r) => pill === "all" || r.kind === pill);
  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl<Pill>
        label="Recap type"
        value={pill}
        onValueChange={setPill}
        options={[
          { value: "all", label: "All" },
          { value: "weekly", label: "Weekly Recap" },
          { value: "monthly", label: "Monthly Recap" },
        ]}
        className="self-start"
      />
      <section aria-labelledby="recap-list" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="recap-list" className="sr-only">
          Recaps
        </h2>
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead className="type-micro text-muted-foreground">Type</TableHead>
              <TableHead className="type-micro text-muted-foreground">Created</TableHead>
              <TableHead className="type-micro text-muted-foreground">Account</TableHead>
              <TableHead className="type-micro text-muted-foreground">Date range</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Trades</TableHead>
              <TableHead className="type-micro text-muted-foreground">Status</TableHead>
              <TableHead className="type-micro text-muted-foreground">Viewed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((r) => (
              <TableRow key={r.id} className="h-11">
                <TableCell>
                  <Link
                    href={`/lab/reports/recaps/${r.id}`}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                      r.viewed ? "font-medium" : "font-semibold",
                    )}
                  >
                    {r.kind === "weekly" ? "Weekly Recap" : "Monthly Recap"}
                    <ChevronRight aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" />
                  </Link>
                  {r.sample ? <span className="type-micro ml-2 rounded-sm bg-raised px-1.5 text-muted-foreground">Sample</span> : null}
                </TableCell>
                <TableCell className="tabular-nums">{r.created}</TableCell>
                <TableCell>FTMO 100k · Challenge</TableCell>
                <TableCell className="tabular-nums">
                  {r.from}–{r.to} Nov 2026
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.stats.trades}</TableCell>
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
    </div>
  );
}
