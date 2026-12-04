import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession } from "./lab-session";

export function generateStaticParams() {
  return LAB_BACKTEST_SESSIONS.sessions.map((s) => ({ session: s.id }));
}

export async function generateMetadata({ params }: PageProps<"/lab/app-shell/backtest/[session]">): Promise<Metadata> {
  const { session } = await params;
  const view = sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE);
  return { title: view ? `${view.session.name} · Backtesting · Lab` : "Backtesting · Lab" };
}

/** A live session's Trades tab (6B-i) on the lab's sample sessions (`mar`, `jan`); nothing is saved. */
export default async function LabAppShellSession({ params }: PageProps<"/lab/app-shell/backtest/[session]">) {
  const { session } = await params;
  if (!sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)) notFound();
  return <LabSession id={session} />;
}
