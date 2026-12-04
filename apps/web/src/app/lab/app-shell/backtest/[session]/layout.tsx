import { notFound } from "next/navigation";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { SessionTabs } from "@/components/backtest/backtest-stats";
import { sessionTitle } from "@/components/backtest/session-page";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSessionActions } from "./lab-session";

/**
 * A session's header, actions and Trades · Stats tabs, drawn once (6C-i, ux-reviewer): switching tabs
 * streams only the body, so focus stays on the tab and the header never redraws (as Models, 3B).
 */
export default async function LabSessionLayout({ params, children }: LayoutProps<"/lab/app-shell/backtest/[session]">) {
  const { session } = await params;
  const view = sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE);
  if (!view) notFound();
  return (
    <BacktestFrame title={sessionTitle(view)} active="session" base={LAB_BT_BASE} collapsed actions={<LabSessionActions id={session} />}>
      <div className="flex flex-col gap-6">
        <SessionTabs base={LAB_BT_BASE} id={session} />
        {children}
      </div>
    </BacktestFrame>
  );
}
