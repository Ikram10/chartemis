import { notFound } from "next/navigation";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { SessionTabs } from "@/components/backtest/backtest-stats";
import { SessionActions, sessionTitle } from "@/components/backtest/session-page";
import { setSessionArchived } from "@/lib/backtest/actions";
import { loadBacktest } from "@/lib/backtest/data";
import { isUuid } from "@/lib/backtest/input";
import { sessionLinks, sessionView } from "@/lib/backtest/view";
import { openSessionNote } from "@/lib/notebook/actions";

/**
 * A session's header, actions and Trades · Stats tabs, drawn once (6C-i, as the lab twin): switching
 * tabs streams only the body, so focus stays on the tab. A session that isn't a UUID, or isn't yours,
 * is not-found before anything else is read.
 */
export default async function SessionLayout({ params, children }: LayoutProps<"/backtest/[session]">) {
  const { session: id } = await params;
  if (!isUuid(id)) notFound();
  const data = await loadBacktest(`/backtest/${id}`);
  const view = sessionView(data, id);
  if (!view) notFound();
  const sid = view.session.id;
  return (
    <BacktestFrame
      title={sessionTitle(view)}
      active="session"
      collapsed
      actions={<SessionActions view={view} archive={setSessionArchived} openNote={openSessionNote} links={sessionLinks(sid)} />}
    >
      <div className="flex flex-col gap-6">
        <SessionTabs base="/backtest" id={sid} />
        {children}
      </div>
    </BacktestFrame>
  );
}
