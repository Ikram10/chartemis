import type { Route } from "next";
import Link from "next/link";
import { FileUp, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { FilterScope, Greyed } from "@/components/filters/filter-scope";
import { isSmallSample } from "@/components/sample-size";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import type { RepTagReport } from "@/lib/reports/figures";
import type { ModelReportLine } from "@/lib/reports/models";
import { ModelsReport } from "./models-report";
import { OverviewTab } from "./overview-tab";
import { PerformanceTab } from "./performance-tab";
import { ReportsProvider, type ReportsValue } from "./reports-context";
import type { ReportsTab } from "./reports-nav";
import { TagReport } from "./tag-report";

/** The tabs the live app shows (3R-iv: unbuilt ones stay hidden). Compare, Calendar and Recaps come with 5D. */
export const LIVE_REPORTS_TABS: readonly ReportsTab[] = ["performance", "overview", "tags", "models"];

export type LiveReportsBody =
  | { readonly tab: "performance" }
  | { readonly tab: "overview" }
  | { readonly tab: "models"; readonly models: readonly ModelReportLine[] }
  | {
      readonly tab: "tags";
      readonly report: RepTagReport;
      readonly categories: readonly { readonly id: string; readonly label: string }[];
      readonly basePath: string;
      readonly descriptions: Readonly<Record<string, string>>;
      readonly query: string;
    };

export interface LiveReportsViewProps {
  readonly value: ReportsValue;
  readonly body: LiveReportsBody;
  /** Set when the URL narrows the trades: how many, and the range. */
  readonly scope: { readonly trades: number; readonly rangeLabel: string } | null;
  /** Plain lines about what the figures leave out (a cap, a failed read, a reset). */
  readonly notes?: readonly string[];
}

/**
 * One live Reports tab (Phase 5C-ii) on the figures the server built from the trades the URL
 * selects. Shared by the real pages and their lab twin (`/lab/app-shell/reports/*`), so both draw the
 * same thing. A narrowed set under 10 trades is greyed and says so (5A).
 */
export function LiveReportsView({ value, body, scope, notes = [] }: LiveReportsViewProps) {
  const trades = value.figures.stats.trades;
  return (
    <ReportsProvider value={value}>
      <div className="flex flex-col gap-4">
        {scope || notes.length || isSmallSample(trades) ? (
          <div className="flex flex-col gap-1">
            {scope ? (
              <FilterScope trades={scope.trades} rangeLabel={scope.rangeLabel} />
            ) : isSmallSample(trades) ? (
              <p className="type-label text-muted-foreground" role="status">
                {value.periodLabel}: {trades} {trades === 1 ? "trade" : "trades"} · under 10 trades, so the figures are greyed
              </p>
            ) : null}
            {notes.map((n) => (
              <p key={n} className="type-label text-muted-foreground" role="status">
                {n}
              </p>
            ))}
          </div>
        ) : null}
        <Greyed when={isSmallSample(trades)}>
          {body.tab === "performance" ? (
            <PerformanceTab />
          ) : body.tab === "overview" ? (
            <OverviewTab />
          ) : body.tab === "models" ? (
            <ModelsReport models={body.models} />
          ) : (
            <TagReport report={body.report} categories={body.categories} basePath={body.basePath} descriptions={body.descriptions} query={body.query} />
          )}
        </Greyed>
      </div>
    </ReportsProvider>
  );
}

/** Reports before the first trade: one plain message and the next step (Q20: no slogan). */
export function ReportsEmpty({ importHref, addAccountHref, hasAccount }: { importHref: string; addAccountHref: string; hasAccount: boolean }): ReactNode {
  return (
    <EmptyState
      title="Reports fill in after your first trades"
      description="Every figure needs trades behind it. Figures under 10 trades are greyed, so the first reports will be marked as a small sample."
      action={
        hasAccount ? (
          <Link href={importHref as Route} className={buttonVariants()}>
            <FileUp aria-hidden strokeWidth={1.5} />
            Import trades
          </Link>
        ) : (
          <Link href={addAccountHref as Route} className={buttonVariants()}>
            <Plus aria-hidden strokeWidth={1.5} />
            Add an account
          </Link>
        )
      }
    />
  );
}
