import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession } from "../lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST_SESSIONS.sessions.map((s) => ({ session: s.id }));
}

export const metadata: Metadata = { title: "Archived session · Backtesting · Lab" };

/** N06 (#181): an archived session keeps its bookmark as text, with no Resume or Edit (and no entry row). */
export default async function LabSessionArchived({ params }: PageProps<"/lab/app-shell/backtest/[session]/archived">) {
  const { session } = await params;
  if (!sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)) notFound();
  return <LabSession id={session} bookmark archived />;
}
