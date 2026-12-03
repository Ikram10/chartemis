import { notFound } from "next/navigation";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { BacktestStats, SessionTabs } from "@/components/backtest/backtest-stats";
import { sessionTitle } from "@/components/backtest/session-page";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { labSessionStats } from "@/lab/backtest-stats";
import { LabSessionActions } from "../lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST.sessions.map((s) => ({ session: s.id }));
}

/** A session's Stats tab (6C, for Checkpoint A) on the lab's sample sessions (`mar`, `jan`). */
export default async function LabAppShellSessionStats({ params }: PageProps<"/lab/app-shell/backtest/[session]/stats">) {
  const { session } = await params;
  const view = sessionView(LAB_BACKTEST, session, LAB_BT_BASE);
  if (!view || (session !== "mar" && session !== "jan")) notFound();
  const firstToGrade = view.trades.find((t) => !t.snapshot);
  return (
    <BacktestFrame title={sessionTitle(view)} active="session" base={LAB_BT_BASE} actions={<LabSessionActions id={session} tab="stats" />}>
      <div className="flex flex-col gap-6">
        <SessionTabs base={LAB_BT_BASE} id={session} active="stats" />
        <BacktestStats view={labSessionStats(session)} gradeHref={firstToGrade ? `${LAB_BT_BASE}/${session}` : null} />
      </div>
    </BacktestFrame>
  );
}
