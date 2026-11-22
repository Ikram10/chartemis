"use client";

import type { RuleOutcome } from "@chartemis/core";
import { ChevronDown, CircleCheck, CircleDashed, CircleMinus, CircleX, Clock, FileText, FileUp, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BowGlyph, MoonPhaseGlyph } from "@/components/glyphs/glyphs";
import { HeatMap, type HeatMapCell } from "@/components/heat-map";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import type { NavId } from "@/components/shell/sidebar";
import { EmptyState, Loader, StatWidgetSkeleton, TableRowsSkeleton } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { EMPTY_NOW, EMPTY_TODAY, emptyStreak, NEW_ACCOUNT } from "@/lab/empty-data";
import { MODEL_SLUGS, strategyBySlug } from "@/lab/models-data";
import { STAGES } from "@/lab/progress-data";
import { MEMO_TEMPLATE_BODY } from "@/lab/start-my-day-data";
import { TemplateText } from "@/components/start-my-day/plan-tab";
import { FILTER_CATEGORIES } from "@/lab/system-data";

export type EmptyScreenId = "dashboard" | "trades" | "reports" | "models" | "progress" | "start-my-day" | "loading";

const IMPORT_HREF = "/lab/import" as Route;
const ADD_HREF = "/lab/add-trade" as Route;

/** "—" with words for screen readers: an empty figure is not a zero result. */
function NoData() {
  return (
    <span className="tabular-nums text-muted-foreground">
      —<span className="sr-only"> no data yet</span>
    </span>
  );
}

function ImportActions({ secondary = true }: { secondary?: boolean }) {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Link href={IMPORT_HREF} className={buttonVariants()}>
        <FileUp aria-hidden strokeWidth={1.5} />
        Import trades
      </Link>
      {secondary ? (
        <Link href={ADD_HREF} className={buttonVariants({ variant: "outline" })}>
          <Plus aria-hidden strokeWidth={1.5} />
          Add trade
        </Link>
      ) : null}
    </div>
  );
}

function Shell({ active, title, collapsed, children }: { active: NavId | null; title: string; collapsed?: boolean; children: ReactNode }) {
  return (
    <AppShell active={active} now={EMPTY_NOW} collapsed={collapsed}>
      <div className="flex flex-col gap-6">
        {title ? <PageHeader breadcrumb="Tracking" title={title} filterCategories={FILTER_CATEGORIES} dateRange="Nov 2026" account={NEW_ACCOUNT.name} /> : null}
        {children}
      </div>
    </AppShell>
  );
}

/* ---------------------------------------------------------------- Dashboard ---------------------------------------------------------------- */

const KPIS = ["Net result", "Trade win %", "Profit factor", "Day win %", "Avg win / avg loss"] as const;

function EmptyDashboard() {
  return (
    <Shell active="dashboard" title="Dashboard">
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <p className="type-body flex items-center gap-2">
          <BowGlyph size={20} className="text-bronze" />
          Start my day: not started. Your plan is due by 07:00.
        </p>
        <Link href="/lab/start-my-day/plan" className={buttonVariants({ variant: "secondary" })}>
          Start my day
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {KPIS.map((k) => (
          <section key={k} aria-label={k} className="card-surface flex flex-col gap-2 p-5">
            <p className="type-label text-muted-foreground">{k}</p>
            <p className="type-kpi">
              <NoData />
            </p>
          </section>
        ))}
      </div>
      <div className="card-surface">
        <EmptyState
          title="No trades yet"
          description="Import your cTrader history, or use Add trade in the sidebar. The dashboard fills in from your first trade."
          action={<ImportActions secondary={false} />}
        />
      </div>
    </Shell>
  );
}

/* ----------------------------------------------------------------- Trades ----------------------------------------------------------------- */

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

function TradesTabs() {
  const views = [
    ["Day", "/lab/empty/trades"],
    ["Week", "/lab/trades/week"],
    ["Trade", "/lab/trades/table"],
  ] as const;
  return (
    <nav aria-label="Trades views" className="inline-flex h-9 w-fit items-center gap-0.5 rounded-md bg-raised p-0.5">
      {views.map(([v, href], i) => (
        <Link key={v} href={href as Route} aria-current={i === 0 ? "page" : undefined} className={cn("inline-flex h-8 items-center rounded-sm px-4 text-sm", focusRing, i === 0 ? "segment-active" : "text-muted-foreground hover:text-foreground")}>
          {v}
        </Link>
      ))}
    </nav>
  );
}

function EmptyTrades() {
  return (
    <Shell active="trades" title="Trades">
      <TradesTabs />
      <div className="card-surface">
        <EmptyState title="No trading days yet" description="Each trading day appears here with its trades, result and notes once you import or add a trade." action={<ImportActions />} />
      </div>
    </Shell>
  );
}

/* ----------------------------------------------------------------- Reports ----------------------------------------------------------------- */

function EmptyReports() {
  return (
    <Shell active="reports" title="Reports">
      <nav aria-label="Reports" className="flex flex-wrap gap-x-6 border-b border-border">
        {(
          [
            ["Performance", "/lab/empty/reports"],
            ["Overview", "/lab/reports/overview"],
            ["Reports", "/lab/reports/tags/model"],
            ["Compare", "/lab/reports/compare/empty"],
            ["Calendar", "/lab/reports/calendar"],
            ["Recaps & Insights", "/lab/reports/recaps"],
          ] as const
        ).map(([t, href], i) => (
          <Link
            key={t}
            href={href as Route}
            aria-current={i === 0 ? "page" : undefined}
            className={cn("inline-flex h-9 items-center gap-1 border-b-2 px-1 text-sm", focusRing, i === 0 ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t}
            {t === "Reports" ? <ChevronDown aria-hidden strokeWidth={1.5} className="size-4" /> : null}
          </Link>
        ))}
      </nav>
      <div className="card-surface">
        <EmptyState title="Reports fill in after your first trades" description="Every figure needs trades behind it. Figures under 10 trades are greyed, so the first reports will be marked as a small sample." action={<ImportActions secondary={false} />} />
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ Models ------------------------------------------------------------------ */

function EmptyModels() {
  return (
    <Shell active="strategies" title="Models">
      <section aria-labelledby="empty-models" className="card-surface flex flex-col gap-4 p-5">
        <h2 id="empty-models" className="type-card-title">
          Your models
        </h2>
        <ul className="flex flex-col">
          {MODEL_SLUGS.map((slug) => (
            <li key={slug} className="flex min-h-12 items-center justify-between gap-3 border-t border-border py-2">
              <Link href={`/lab/strategies/${slug}/rules`} className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                {strategyBySlug(slug)!.name}
              </Link>
              <span className="type-label flex gap-6 text-muted-foreground">
                <span>
                  Trades <span className="tabular-nums">0</span>
                </span>
                <span>
                  Net <NoData />
                </span>
                <span>
                  Win rate <NoData />
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="type-body text-muted-foreground">Your three models are ready with their rubric. Statistics start with the first trade you log against each one.</p>
        <Link href="/lab/strategies/slq/rules" className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
          View the SLQ rules
        </Link>
      </section>
    </Shell>
  );
}

/* ----------------------------------------------------------------- Progress ----------------------------------------------------------------- */

const OUTCOME: Record<RuleOutcome, { label: string; icon: typeof Clock }> = {
  met: { label: "Met", icon: CircleCheck },
  missed: { label: "Missed", icon: CircleX },
  open: { label: "Open", icon: Clock },
  "not-applicable": { label: "No trades", icon: CircleMinus },
  "not-recorded": { label: "Not recorded", icon: CircleDashed },
};

function emptyHeatMap(): HeatMapCell[] {
  const cells: HeatMapCell[] = [];
  for (let d = new Date(Date.UTC(2026, 7, 31)); d <= new Date(Date.UTC(2026, 10, EMPTY_NOW.day)); d.setUTCDate(d.getUTCDate() + 1)) {
    const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    const date = d.toISOString().slice(0, 10);
    cells.push({ date, value: null, label: date < NEW_ACCOUNT.startDate ? `${label}: before the account start` : `${label}: nothing to score yet` });
  }
  return cells;
}

function EmptyProgress() {
  const streak = emptyStreak();
  return (
    <Shell active="progress" title="Progress Tracker">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[16rem_minmax(0,1fr)_minmax(0,1.6fr)]">
        <section aria-labelledby="empty-streak" className="card-surface flex flex-col gap-2 self-start p-5">
          <h2 id="empty-streak" className="type-label text-muted-foreground">
            Perfect-day streak
          </h2>
          {streak.best === 0 ? (
            <p className="type-body flex items-baseline gap-2">
              <span className="type-kpi">
                <NoData />
              </span>
              No streak yet
            </p>
          ) : (
            <p className="flex items-baseline gap-2">
              <span className="type-kpi tabular-nums">{streak.current}</span>
              <span className="type-body text-muted-foreground">perfect days</span>
            </p>
          )}
          <p className="type-label text-muted-foreground">Your first day is scored once it ends.</p>
        </section>
        <section aria-labelledby="empty-today" className="card-surface flex flex-col gap-4 p-5">
          <h2 id="empty-today" className="type-label text-muted-foreground">
            Today · Mon 23 Nov
          </h2>
          {STAGES.map((stage) => {
            const rules = EMPTY_TODAY.filter((r) => r.rule === "journal-by" ? stage.id === "prepare" : stage.id === "trade");
            return (
              <div key={stage.id} className="flex flex-col gap-1">
                <h3 className="type-card-title">{stage.label}</h3>
                {rules.length ? (
                  <ul className="flex flex-col">
                    {rules.map((r) => {
                      const o = OUTCOME[r.outcome];
                      const Icon = o.icon;
                      return (
                        <li key={r.rule} className="flex min-h-10 items-center justify-between gap-3 border-t border-border py-2">
                          <span className="type-body">{r.title}</span>
                          <span className="type-label inline-flex items-center gap-1.5 text-muted-foreground">
                            <Icon aria-hidden strokeWidth={1.5} className="size-4" />
                            {o.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="type-body border-t border-border py-2 text-muted-foreground">No {stage.label} rules.</p>
                )}
              </div>
            );
          })}
          <Link href="/lab/start-my-day/plan" className={cn(buttonVariants(), "self-start")}>
            Start my day
          </Link>
        </section>
        <section aria-labelledby="empty-heat" className="card-surface flex flex-col gap-3 self-start p-5">
          <h2 id="empty-heat" className="type-label text-muted-foreground">
            Progress tracker
          </h2>
          <div className="overflow-x-auto">
            <HeatMap cells={emptyHeatMap()} weekdaysOnly size="lg" />
          </div>
        </section>
      </div>
    </Shell>
  );
}

/* --------------------------------------------------------------- Start My Day --------------------------------------------------------------- */

function EmptyStartMyDay() {
  return (
    <Shell active={null} title="" collapsed>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="type-page-title">Start my day</h1>
          <span className="type-body text-muted-foreground">Mon, 23 Nov 2026</span>
        </div>
        <nav aria-label="Start my day" className="inline-flex h-9 items-center gap-0.5 rounded-md bg-raised p-0.5">
          <Link href={"/lab/empty/start-my-day" as Route} aria-current="page" className={cn("segment-active inline-flex h-8 items-center rounded-sm px-4 text-sm", focusRing)}>
            Plan &amp; Trade
          </Link>
          <Link href={"/lab/start-my-day/review" as Route} className={cn("inline-flex h-8 items-center rounded-sm px-4 text-sm text-muted-foreground hover:text-foreground", focusRing)}>
            Review your day
          </Link>
        </nav>
        <Link href={IMPORT_HREF} className={buttonVariants({ variant: "outline" })}>
          <FileUp aria-hidden strokeWidth={1.5} />
          Import trades
        </Link>
      </div>
      <div className="card-surface flex flex-wrap items-center gap-4 px-5 py-3">
        <BowGlyph size={28} className="text-bronze" />
        <MoonPhaseGlyph phase="new" size={40} />
        <p className="type-body">
          0 of 5 stages <span className="text-muted-foreground">· Your plan is due by 07:00</span>
        </p>
      </div>
      <section aria-labelledby="empty-plan" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="empty-plan" className="type-card-title">
            Today&apos;s plan
          </h2>
          <button type="button" className={buttonVariants()}>
            <FileText aria-hidden strokeWidth={1.5} />
            Choose template
          </button>
        </div>
        <p className="type-label text-muted-foreground">The Pre-Market Bias Memo, unfilled. Fill it in before 07:00.</p>
        <TemplateText body={MEMO_TEMPLATE_BODY} className="rounded-md border border-border p-4" />
      </section>
    </Shell>
  );
}

/* ----------------------------------------------------------------- Loading ----------------------------------------------------------------- */

function LoadingScreen() {
  return (
    <Shell active="dashboard" title="Dashboard">
      <Loader />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {KPIS.map((k) => (
          <StatWidgetSkeleton key={k} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="card-surface flex flex-col gap-3 p-5" aria-hidden>
          <Skeleton className="h-[18px] w-32" />
          <Skeleton className="h-56 w-full" />
        </div>
        <div className="card-surface p-5">
          <TableRowsSkeleton rows={5} />
        </div>
      </div>
    </Shell>
  );
}

export function EmptyScreen({ screen }: { screen: EmptyScreenId }) {
  switch (screen) {
    case "dashboard":
      return <EmptyDashboard />;
    case "trades":
      return <EmptyTrades />;
    case "reports":
      return <EmptyReports />;
    case "models":
      return <EmptyModels />;
    case "progress":
      return <EmptyProgress />;
    case "start-my-day":
      return <EmptyStartMyDay />;
    case "loading":
      return <LoadingScreen />;
  }
}
