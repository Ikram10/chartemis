"use client";

import { InsightMark } from "@/components/insights/insight-mark";
import { DAY_INSIGHT_KEYS, INSIGHTS, TRADE_INSIGHT_KEYS, type InsightKey } from "@chartemis/core";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BASELINE_NOTE, INSIGHT_RULES, insightSentence } from "@/lib/insights/copy";
import { useViewMode } from "@/lib/view-mode";
import { cn } from "@/lib/utils";

const TONE_CLASS = { warning: "text-ochre", positive: "text-laurel", info: "text-moonlight" } as const;
const TONE_WORD = { warning: "Watch", positive: "Good", info: "Note" } as const;
const NEEDS: Partial<Record<string, string>> = { mfe: "Typed MFE", mae: "Typed MAE", "daily-stop": "Your daily stop", progress: "Progress rules", history: "10 trades of history" };

export interface CatalogueProps {
  /** How often each fired on the data shown (the fixture month in the lab). */
  readonly counts: Readonly<Partial<Record<InsightKey, number>>>;
  readonly sampleFacts: Readonly<Record<InsightKey, Readonly<Record<string, number>>>>;
  /** "Fixture month" */
  readonly countsLabel: string;
}

function Section({ title, keys, props }: { title: string; keys: readonly InsightKey[]; props: CatalogueProps }) {
  const privacy = useViewMode((s) => s.mode) === "privacy";
  const id = `insights-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-3 p-5">
      <h2 id={id} className="type-card-title">
        {title}
      </h2>
      <Table className="table-fixed text-[13px]" scrollLabel={title}>
        <colgroup>
          <col className="w-[24%]" />
          <col className="w-[26%]" />
          <col className="w-[26%]" />
          <col className="w-[14%]" />
          <col className="w-[10%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">Insight</TableHead>
            <TableHead className="type-micro text-muted-foreground">Fires when (proposed)</TableHead>
            <TableHead className="type-micro text-muted-foreground">Sample sentence</TableHead>
            <TableHead className="type-micro text-muted-foreground">Needs</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">{props.countsLabel}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {keys.map((k) => {
            const m = INSIGHTS[k];
            const needs = m.needs.flatMap((n) => (NEEDS[n] ? [NEEDS[n]] : []));
            return (
              <TableRow key={k}>
                <TableCell className="align-top">
                  <span className="inline-flex items-start gap-2">
                    <InsightMark size={16} className={cn("mt-0.5 shrink-0", TONE_CLASS[m.tone])} />
                    <span className="flex flex-col">
                      <span className="whitespace-normal font-medium">{m.label}</span>
                      <span className={cn("type-label", m.tone === "warning" ? "text-foreground" : TONE_CLASS[m.tone])}>{TONE_WORD[m.tone]}</span>
                    </span>
                  </span>
                </TableCell>
                <TableCell className="whitespace-normal align-top">{INSIGHT_RULES[k]}</TableCell>
                <TableCell className="whitespace-normal align-top text-muted-foreground">{insightSentence({ key: k, facts: props.sampleFacts[k] }, { privacy })}</TableCell>
                <TableCell className="whitespace-normal align-top text-muted-foreground">{needs.length ? needs.join(" · ") : "Fills"}</TableCell>
                <TableCell className={cn("text-right align-top tabular-nums", !props.counts[k] && "text-muted-foreground")}>{props.counts[k] ?? 0}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

/**
 * Every fill-based insight (5E), its proposed rule, a sample sentence and how often it fired: the
 * Checkpoint A table. Price-path insights wait for price data (V2) and aren't listed.
 */
export function InsightsCatalogue(props: CatalogueProps) {
  return (
    <div className="flex flex-col gap-6">
      <p className="type-body max-w-[80ch] text-muted-foreground">
        Insights are computed from your fills on read, never stored and never written by AI. {BASELINE_NOTE} Sample sentences use sample numbers. Green to breakeven, green to red,
        red to green, most time in drawdown and not strong need price data (V2).
      </p>
      <Section title="On the trade" keys={TRADE_INSIGHT_KEYS} props={props} />
      <Section title="On the day" keys={DAY_INSIGHT_KEYS} props={props} />
    </div>
  );
}
