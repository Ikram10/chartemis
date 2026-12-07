import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession } from "../lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST_SESSIONS.sessions.map((s) => ({ session: s.id }));
}

export const metadata: Metadata = { title: "Grading in place · Backtesting · Lab" };

/** V1.2 P1: the session page with its grading drawer open, as Enter on the row or "Grade #N" opens it. */
export default async function LabSessionGrading({ params }: PageProps<"/lab/app-shell/backtest/[session]/grading">) {
  const { session } = await params;
  if (!sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)) notFound();
  return <LabSession id={session} gradingOpen />;
}
