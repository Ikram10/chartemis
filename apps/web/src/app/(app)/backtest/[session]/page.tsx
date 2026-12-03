import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { SessionActions, SessionPage, sessionTitle } from "@/components/backtest/session-page";
import { Workbench } from "@/components/backtest/workbench";
import { saveQuickTrade, setSessionArchived, undoQuickTrade } from "@/lib/backtest/actions";
import { loadBacktest } from "@/lib/backtest/data";
import { isUuid } from "@/lib/backtest/input";
import { openSessionNote } from "@/lib/notebook/actions";
import { sessionView } from "@/lib/backtest/view";
import { loadWorkbench } from "@/lib/backtest/workbench";

export const metadata: Metadata = { title: "Session · Backtesting" };

/**
 * A session (Phase 6B-i): its name is the page title, its actions sit beside it, and the body is
 * `SessionPage`, shared with the lab twin. `loading.tsx` draws the frame while it loads.
 */
export default async function SessionRoute({ params }: PageProps<"/backtest/[session]">) {
  const { session: id } = await params;
  if (!isUuid(id)) notFound();
  const data = await loadBacktest(`/backtest/${id}`);
  const view = sessionView(data, id);
  if (!view) notFound();
  const sid = view.session.id;
  const workbench = view.session.archived ? null : await loadWorkbench(view.session, view.trades.at(-1)?.openedAt ?? null);
  const links = { addTrade: `/add-trade?session=${sid}`, importCsv: `/import?session=${sid}`, edit: `/backtest/${sid}/edit`, tradeBase: "/trades" };
  return (
    <BacktestFrame
      title={sessionTitle(view)}
      active="session"
      collapsed
      actions={<SessionActions view={view} archive={setSessionArchived} openNote={openSessionNote} links={links} />}
    >
      <SessionPage
        view={view}
        gradesRead={data.gradesRead}
        links={links}
        timeZone={data.timeZone}
        workbench={workbench ? <Workbench data={workbench} save={saveQuickTrade} undo={undoQuickTrade} gradeBase={`/backtest/${sid}/grade`} /> : null}
      />
    </BacktestFrame>
  );
}
