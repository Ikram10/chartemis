import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession } from "../lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST_SESSIONS.sessions.map((s) => ({ session: s.id }));
}

export const metadata: Metadata = { title: "Replay bookmark · Backtesting · Lab" };

/** N06 (#181): the session with a saved replay bookmark: Resume fills the row, Edit opens the form. Nothing is saved. */
export default async function LabSessionBookmark({ params }: PageProps<"/lab/app-shell/backtest/[session]/bookmark">) {
  const { session } = await params;
  if (!sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)) notFound();
  return <LabSession id={session} bookmark />;
}
