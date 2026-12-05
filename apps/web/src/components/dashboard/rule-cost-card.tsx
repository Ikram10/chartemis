"use client";

import type { Route } from "next";
import Link from "next/link";
import { isSmallSample, LowSamplePill } from "@/components/sample-size";
import { signedR } from "@/components/reports/stat-parts";
import type { CostlyRule } from "@/lib/dashboard/rule-cost";
import { cn } from "@/lib/utils";
import { DashboardCard } from "./dashboard-card";

/**
 * Rule cost this month (V1.1 P1-12, F11): the three rules costing you the most R, each linked to its
 * model's rules, and the whole list one click away on Reports → Models and rules. Always in R (a
 * cost is measured against the trades that kept the rule). A rule decided on fewer than 10 graded
 * trades is greyed, with the card's one Low sample pill.
 */
export function RuleCostCard({
  rules,
  period,
  modelHref,
  reportHref,
}: {
  rules: readonly CostlyRule[];
  /** "November 2026". */
  period: string;
  /** The model's Rules tab, by model id; a model missing here gets no link. */
  modelHref: Readonly<Record<string, string>>;
  reportHref: string;
}) {
  const small = rules.some((r) => isSmallSample(r.applied));
  return (
    <DashboardCard
      id="rule-cost"
      title="Rules costing you most"
      definition="Rule cost: (the average R of trades that missed the rule − the average R of trades that kept it) × the times it was missed. Graded trades this month, discretionary ones left out."
      aside={small ? <LowSamplePill text="Greyed rules were decided on fewer than 10 graded trades: the cost may change a lot." /> : <span className="type-label text-muted-foreground">{period}</span>}
    >
      {rules.length ? (
        <ol className="flex flex-col divide-y divide-border">
          {rules.map((r) => {
            const href = modelHref[r.modelId];
            const low = isSmallSample(r.applied);
            return (
              <li key={`${r.modelId}:${r.ruleId}`} className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                <div className={cn("flex min-w-0 flex-col gap-0.5", low && "text-muted-foreground")}>
                  <span className="type-body line-clamp-2">{r.text}</span>
                  <span className="type-label text-muted-foreground">
                    {href ? (
                      <Link href={href as Route} className="underline decoration-border underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring">
                        {r.modelName}
                      </Link>
                    ) : (
                      r.modelName
                    )}
                    {r.retired ? " · no longer in the model" : ""} · missed {r.missed} of {r.applied}
                    {low ? <span className="sr-only"> (low sample)</span> : null}
                  </span>
                </div>
                <span className={cn("type-body shrink-0 font-semibold tabular-nums", low ? "text-muted-foreground" : "text-terracotta")}>{signedR(r.costR)}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="type-body text-muted-foreground">No rule has cost you R this month.</p>
      )}
      <Link href={reportHref as Route} className="type-label mt-auto self-start text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
        Every rule&apos;s cost · Models and rules
      </Link>
    </DashboardCard>
  );
}
