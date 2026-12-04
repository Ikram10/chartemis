import { notFound } from "next/navigation";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { sessionTitle } from "@/components/backtest/session-page";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession, LabSessionActions } from "./lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST.sessions.map((s) => ({ session: s.id }));
}

/** A live session's page (6B-i) on the lab's sample sessions (`mar`, `jan`); nothing is saved. */
export default async function LabAppShellSession({ params }: PageProps<"/lab/app-shell/backtest/[session]">) {
  const { session } = await params;
  const view = sessionView(LAB_BACKTEST, session, LAB_BT_BASE);
  if (!view) notFound();
  return (
    <BacktestFrame title={sessionTitle(view)} active="session" base={LAB_BT_BASE} collapsed actions={<LabSessionActions id={session} />}>
      <LabSession id={session} />
    </BacktestFrame>
  );
}
