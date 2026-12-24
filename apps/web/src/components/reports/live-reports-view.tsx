import type { Route } from "next";
import Link from "@/components/ui/link";
import { FileUp, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { PackSource } from "@/components/copy-pack-button";
import { FilterScope, Greyed } from "@/components/filters/filter-scope";
import { isSmallSample } from "@/components/sample-size";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import type { SpecCategory } from "@/lib/analytics/filter-params";
import type { CalendarView } from "@/lib/reports/calendar";
import type { CompareGroupId, RepCompareSide } from "@/lib/reports/compare";
import type { RepTagReport } from "@/lib/reports/figures";
import type { LiveBucketBody } from "@/lib/reports/live-5d";
import { parseRecapId, type RepRecap, type RepRecapSummary } from "@/lib/reports/recaps";
import { ExecutionBiasCard } from "./execution-bias-card";
import { BucketReport, PsychologyReport, RiskReport, WinsLossesReport } from "./bucket-report";
import { TimeScatters } from "./time-scatters";
import { CalendarTab } from "./calendar-tab";
import { CompareTab } from "./compare-tab";
import { MarkRecapViewed } from "./mark-recap-viewed";
import { RecapView } from "./recap-view";
import { RecapsTab } from "./recaps-tab";
import type { ModelReportLine } from "@/lib/reports/models";
import { ModelsReport } from "./models-report";
import { OverviewTab } from "./overview-tab";
import { PerformanceTab } from "./performance-tab";
import { ReportsProvider, type ReportsValue } from "./reports-context";
import { BUCKET_TABS, TOOL_TABS, type ReportsTab } from "@/lib/reports/tabs";
import type { CustomStatsView, PivotView, WhatIfView } from "@/lib/reports/tools";
import { CustomStatsReport, PivotReport, WhatIfReport } from "./tools";
import { TagReport } from "./tag-report";

/** The tabs the live app shows (3R-iv: unbuilt ones stay hidden); every one is built since 5F-ii. */
export const LIVE_REPORTS_TABS: readonly ReportsTab[] = ["performance", "overview", "tags", "models", ...BUCKET_TABS.map((b) => b.id), ...TOOL_TABS.map((b) => b.id), "compare", "calendar", "recaps"];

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
    }
  | { readonly tab: "compare"; readonly spec: readonly SpecCategory[]; readonly groups: Readonly<Record<CompareGroupId, string>>; readonly sides: readonly [RepCompareSide, RepCompareSide] | null }
  | { readonly tab: "calendar"; readonly view: CalendarView; readonly statsLabel: string }
  | { readonly tab: "recaps"; readonly recaps: readonly RepRecapSummary[] }
  | { readonly tab: "recap"; readonly recap: RepRecap; readonly markViewed: boolean; readonly pack?: PackSource }
  | (LiveBucketBody & { readonly closeHref?: string })
  | { readonly tab: "what-if"; readonly view: WhatIfView }
  | { readonly tab: "pivot"; readonly view: PivotView }
  | { readonly tab: "custom-stats"; readonly view: CustomStatsView };

/** Tabs whose groups are not the header's selection, so a small selection doesn't grey them (Compare, Recaps). */
const OWN_SET = new Set(["compare", "recaps", "recap"]);

export interface LiveReportsViewProps {
  readonly value: ReportsValue;
  readonly body: LiveReportsBody;
  /** Set when the URL narrows the trades: how many, and the range. */
  readonly scope: { readonly trades: number; readonly rangeLabel: string } | null;
  /** Plain lines about what the figures leave out (a cap, a failed read, a reset). */
  readonly notes?: readonly string[];
  /**
   * S5A: the premium Performance tab (default off). Signed-in Reports and the lab twin pass it; the twin
   * also needs the lab's premium switch, and the legacy lab never shows it.
   */
  readonly performancePreview?: boolean;
}

/**
 * One live Reports tab (Phase 5C-ii) on the figures the server built from the trades the URL
 * selects. Shared by the real pages and their lab twin (`/lab/app-shell/reports/*`), so both draw the
 * same thing. A narrowed set under 10 trades is greyed and says so (5A).
 */
export function LiveReportsView({ value, body, scope, notes = [], performancePreview = false }: LiveReportsViewProps) {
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
        <Greyed when={isSmallSample(trades) && !OWN_SET.has(body.tab) && !BUCKET_TABS.some((b) => b.id === body.tab) && !TOOL_TABS.some((b) => b.id === body.tab)}>
          {body.tab === "performance" ? (
            <PerformanceTab preview={performancePreview} />
          ) : body.tab === "overview" ? (
            <OverviewTab />
          ) : body.tab === "models" ? (
            <ModelsReport models={body.models} />
          ) : body.tab === "tags" ? (
            <TagReport report={body.report} categories={body.categories} basePath={body.basePath} descriptions={body.descriptions} query={body.query} />
          ) : body.tab === "compare" ? (
            <CompareTab spec={body.spec} groups={body.groups} sides={body.sides} />
          ) : body.tab === "calendar" ? (
            <CalendarTab view={body.view} statsLabel={body.statsLabel} />
          ) : body.tab === "recaps" ? (
            <RecapsTab recaps={body.recaps} />
          ) : body.tab === "recap" ? (
            <>
              {body.markViewed ? <MarkRecapViewed id={body.recap.id} /> : null}
              <RecapView recap={body.recap} reviewHref={weeklyReviewHref(body.recap.id)} pack={body.pack} />
            </>
          ) : body.tab === "what-if" ? (
            <WhatIfReport view={body.view} />
          ) : body.tab === "pivot" ? (
            <PivotReport view={body.view} />
          ) : body.tab === "custom-stats" ? (
            <CustomStatsReport view={body.view} />
          ) : body.tab === "risk" ? (
            <RiskReport view={body.risk} />
          ) : body.tab === "wins-losses" ? (
            <WinsLossesReport view={body.winsLosses} />
          ) : body.tab === "psychology" ? (
            <PsychologyReport view={body.psychology} closeHref={body.closeHref ?? "/today/close"} />
          ) : (
            <div className="flex flex-col gap-6">
              <BucketReport sections={body.sections} intro={body.tab === "grades" && body.bias ? <ExecutionBiasCard view={body.bias} /> : undefined} />
              {body.tab === "day-time" && body.scatter ? <TimeScatters points={body.scatter.points} trades={body.scatter.trades} zoneLabel={body.scatter.zoneLabel ?? "your zone"} /> : null}
            </div>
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

/** A weekly recap's week to review (audit P1-2); null on a monthly recap. */
function weeklyReviewHref(id: string): string | null {
  const p = parseRecapId(id);
  return p?.kind === "weekly" ? `/review/${p.from}` : null;
}
