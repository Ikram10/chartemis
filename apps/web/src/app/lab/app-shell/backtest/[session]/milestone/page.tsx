import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession } from "../lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST_SESSIONS.sessions.map((s) => ({ session: s.id }));
}

export const metadata: Metadata = { title: "Sample milestone · Backtesting · Lab" };

/** Audit P2-3: the session's strip as it reads once 30 rule-following trades are graded (a sample; the session itself has fewer). */
export default async function LabSessionMilestone({ params }: PageProps<"/lab/app-shell/backtest/[session]/milestone">) {
  const { session } = await params;
  if (!sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)) notFound();
  return <LabSession id={session} milestoneTrades={30} />;
}
