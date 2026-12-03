import { notFound } from "next/navigation";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession } from "./lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST.sessions.map((s) => ({ session: s.id }));
}

/** A live session's page (6B-i) on the lab's sample sessions (`mar`, `jan`); nothing is saved. */
export default async function LabAppShellSession({ params }: PageProps<"/lab/app-shell/backtest/[session]">) {
  const { session } = await params;
  if (!LAB_BACKTEST.sessions.some((s) => s.id === session)) notFound();
  return (
    <BacktestFrame title="Session" active="session" base={LAB_BT_BASE} collapsed>
      <LabSession id={session} />
    </BacktestFrame>
  );
}
