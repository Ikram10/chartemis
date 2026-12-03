import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BacktestStats } from "@/components/backtest/backtest-stats";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { labSessionStats } from "@/lab/backtest-stats";

export function generateStaticParams() {
  return LAB_BACKTEST.sessions.map((s) => ({ session: s.id }));
}

export async function generateMetadata({ params }: PageProps<"/lab/app-shell/backtest/[session]/stats">): Promise<Metadata> {
  const { session } = await params;
  const view = sessionView(LAB_BACKTEST, session, LAB_BT_BASE);
  return { title: view ? `${view.session.name} · Stats · Backtesting · Lab` : "Backtesting · Lab" };
}

/** A session's Stats tab (6C, for Checkpoint A) on the lab's sample sessions (`mar`, `jan`). */
export default async function LabAppShellSessionStats({ params }: PageProps<"/lab/app-shell/backtest/[session]/stats">) {
  const { session } = await params;
  const view = sessionView(LAB_BACKTEST, session, LAB_BT_BASE);
  if (!view || (session !== "mar" && session !== "jan")) notFound();
  // The lab's grading opens on its sample trade; the live page links the first ungraded trade's grading.
  const firstToGrade = view.trades.find((t) => !t.snapshot);
  return <BacktestStats view={labSessionStats(session)} notGradedHref={firstToGrade ? "/lab/grade" : null} />;
}
