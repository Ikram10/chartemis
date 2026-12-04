import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BacktestStats, SessionRuleSets } from "@/components/backtest/backtest-stats";
import { backtestStats } from "@/lib/backtest/stats";
import { pickCohort, sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import type { BtTrade } from "@/lab/backtest-data";
import { labStatsInput } from "@/lab/backtest-stats";

export function generateStaticParams() {
  return LAB_BACKTEST_SESSIONS.sessions.map((s) => ({ session: s.id }));
}

export async function generateMetadata({ params }: PageProps<"/lab/app-shell/backtest/[session]/stats">): Promise<Metadata> {
  const { session } = await params;
  const view = sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE);
  return { title: view ? `${view.session.name} · Stats · Backtesting · Lab` : "Backtesting · Lab" };
}

type Search = Promise<Record<string, string | string[] | undefined>>;

/** The URL picks a rule set (Q194), so the body streams in behind a placeholder. */
async function Body({ session, searchParams }: { session: string; searchParams: Search }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const view = sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)!;
  const stats = `${LAB_BT_BASE}/${session}/stats`;
  const pick = pickCohort(view.trades, LAB_BACKTEST_SESSIONS, { model: one(sp.model), cohort: one(sp.cohort) }, (m, h) => `${stats}?model=${encodeURIComponent(m)}&cohort=${h}`, stats, LAB_BACKTEST_SESSIONS.trades);
  // The lab's grading opens on its sample trade; the live page links the first ungraded trade's grading.
  const firstToGrade = view.trades.find((t) => !t.snapshot);
  // One rule set keeps the session's discretionary and ungraded trades, so they're still counted apart (Q186).
  const apart = view.trades.filter((t) => !t.snapshot || t.snapshot.discretionary);
  const trades = (pick.cohort ? [...pick.cohort.trades, ...apart] : view.trades) as readonly BtTrade[];
  return (
    <div className="flex flex-col gap-6">
      <SessionRuleSets pick={pick} />
      <BacktestStats view={backtestStats(labStatsInput(trades))} notGradedHref={firstToGrade ? "/lab/grade" : null} />
    </div>
  );
}

/** A session's Stats tab (6C) on the lab's sample sessions (`mar`, `jan`, and `may`, which spans two rule sets, Q194). */
export default async function LabAppShellSessionStats({ params, searchParams }: PageProps<"/lab/app-shell/backtest/[session]/stats">) {
  const { session } = await params;
  if (!sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)) notFound();
  return (
    <Suspense fallback={<div aria-busy className="card-surface h-[480px]"><span className="sr-only">Loading the session&apos;s stats</span></div>}>
      <Body session={session} searchParams={searchParams as Search} />
    </Suspense>
  );
}
