import type { Metadata } from "next";
import { isValidTimeZone } from "@chartemis/core";
import { notFound } from "next/navigation";
import { SessionGrading } from "@/components/backtest/session-grading";
import { SessionPage } from "@/components/backtest/session-page";
import { Workbench } from "@/components/backtest/workbench";
import { saveQuickTrade, setSessionTradeRemoved, undoQuickTrade } from "@/lib/backtest/actions";
import { loadBacktest } from "@/lib/backtest/data";
import { loadSessionGrading } from "@/lib/backtest/grading-actions";
import { isUuid } from "@/lib/backtest/input";
import { sessionLinks, sessionView } from "@/lib/backtest/view";
import { loadWorkbench } from "@/lib/backtest/workbench";
import { initialHideResults } from "@/lib/grading/preference";
import { addInstrument } from "@/lib/settings/actions";

export async function generateMetadata({ params }: PageProps<"/backtest/[session]">): Promise<Metadata> {
  const { session: id } = await params;
  const view = isUuid(id) ? sessionView(await loadBacktest(`/backtest/${id}`), id) : null;
  return { title: view ? `${view.session.name} · Backtesting` : "Session · Backtesting" };
}

/**
 * A session's Trades tab (Phase 6B): the workbench and the session's trades. The header, actions and
 * tabs are the layout's; `SessionPage` is shared with the lab twin.
 */
export default async function SessionRoute({ params }: PageProps<"/backtest/[session]">) {
  const { session: id } = await params;
  if (!isUuid(id)) notFound();
  const data = await loadBacktest(`/backtest/${id}`);
  const view = sessionView(data, id);
  if (!view) notFound();
  const sid = view.session.id;
  const workbench = view.session.archived ? null : await loadWorkbench(view.session, view.trades.map((t) => t.openedAt));
  return (
    // V1.2 P1: Enter on the row, and "Grade #N", grade in a drawer over this page.
    <SessionGrading session={sid} load={loadSessionGrading} initialHideResults={await initialHideResults()}>
    <SessionPage
      view={view}
      gradesRead={data.gradesRead}
      links={sessionLinks(sid)}
      remove={setSessionTradeRemoved}
      // The list's times are as the chart shows them, like the row's (0032).
      timeZone={view.session.chartZone && isValidTimeZone(view.session.chartZone) ? view.session.chartZone : data.timeZone}
      workbench={workbench ? <Workbench data={workbench} save={saveQuickTrade} undo={undoQuickTrade} gradeBase={`/backtest/${sid}/grade`} editHref={`/backtest/${sid}/edit?focus=rates`} addInstrument={addInstrument} shots /> : null}
    />
    </SessionGrading>
  );
}
