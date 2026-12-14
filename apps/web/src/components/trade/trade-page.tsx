import { AppShell } from "@/components/shell/app-shell";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { labInsightsOfTrade } from "@/lab/insights-data";
import type { TradePageData } from "@/lab/trade-page-data";
import { AttachmentsTab, ExecutionsTab, StrategyTab } from "./other-tabs";
import { StatsTab, type ExcursionOptions } from "./stats-tab";
import { TradeHeader } from "./trade-header";
import { TradePane, type PaneId } from "./trade-pane";

export type TabId = "stats" | "strategy" | "executions" | "attachments";

export interface TradePageProps {
  readonly trade: TradePageData;
  readonly tab?: TabId;
  readonly pane?: PaneId;
  readonly excursion?: ExcursionOptions;
  /** Opens the header's Insights list (lab capture `?insights=open`). */
  readonly insightsOpen?: boolean;
}

/**
 * The Trade page (design-direction §2.4): header, a left column with Stats · Strategy ·
 * Executions · Attachments, and a right pane with Chart · Notes · Running P&L. The sidebar opens
 * collapsed here (§2.1).
 */
export function TradePage({ trade, tab = "stats", pane = "chart", excursion, insightsOpen = false }: TradePageProps) {
  return (
    <AppShell active="trades" now={LAB_NOW} collapsed>
      <div className="flex flex-col gap-5">
        <TradeHeader trade={trade} insights={labInsightsOfTrade(trade.slug)} insightsOpen={insightsOpen} />
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(360px,420px)_minmax(0,1fr)]">
          <Tabs defaultValue={tab} className="gap-4">
            <TabsList>
              <TabsTrigger value="stats">Stats</TabsTrigger>
              <TabsTrigger value="strategy">Strategy</TabsTrigger>
              <TabsTrigger value="executions">Executions</TabsTrigger>
              <TabsTrigger value="attachments">Attachments</TabsTrigger>
            </TabsList>
            <TabsContent value="stats">
              <StatsTab trade={trade} excursion={excursion} />
            </TabsContent>
            <TabsContent value="strategy">
              <StrategyTab trade={trade} />
            </TabsContent>
            <TabsContent value="executions">
              <ExecutionsTab trade={trade} />
            </TabsContent>
            <TabsContent value="attachments">
              <AttachmentsTab trade={trade} />
            </TabsContent>
          </Tabs>
          <TradePane trade={trade} defaultPane={pane} className="xl:sticky xl:top-4 xl:max-h-[calc(100dvh-88px)] xl:overflow-y-auto" />
        </div>
      </div>
    </AppShell>
  );
}
