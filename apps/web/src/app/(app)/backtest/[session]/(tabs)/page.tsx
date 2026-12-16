import type { Metadata } from "next";
import { isValidTimeZone } from "@chartemis/core";
import { notFound } from "next/navigation";
import { BookmarkProvider, BookmarkWorkbench, LiveBookmarkStrip } from "@/components/backtest/bookmark-live";
import { SessionGrading } from "@/components/backtest/session-grading";
import { SessionPage } from "@/components/backtest/session-page";
import { saveQuickTrade, setSessionTradeRemoved, undoQuickTrade } from "@/lib/backtest/actions";
import { saveBookmark } from "@/lib/backtest/bookmark-actions";
import { loadBookmark } from "@/lib/backtest/bookmark-data";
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
  const [workbench, bookmark] = await Promise.all([
    view.session.archived ? null : loadWorkbench(view.session, view.trades.map((t) => t.openedAt)),
    loadBookmark(sid),
  ]);
  // The list's times, the row's and the bookmark's resume are as the chart shows them (0032).
  const chartZone = view.session.chartZone && isValidTimeZone(view.session.chartZone) ? view.session.chartZone : data.timeZone;
  return (
    // V1.2 P1: Enter on the row, and "Grade #N", grade in a drawer over this page.
    <SessionGrading session={sid} load={loadSessionGrading} initialHideResults={await initialHideResults()}>
    {/* N06: the replay bookmark (0040) above the entry row; Resume fills the row, never saves. */}
    <BookmarkProvider session={sid} initial={bookmark} save={saveBookmark}>
    <SessionPage
      view={view}
      gradesRead={data.gradesRead}
      links={sessionLinks(sid)}
      remove={setSessionTradeRemoved}
      timeZone={chartZone}
      bookmark={<LiveBookmarkStrip archived={view.session.archived} rowZone={workbench?.chartZone ?? workbench?.settings.timeZone ?? chartZone} instruments={(workbench?.instruments ?? []).map((i) => ({ symbol: i.symbol, label: i.label }))} />}
      workbench={workbench ? <BookmarkWorkbench data={workbench} save={saveQuickTrade} undo={undoQuickTrade} gradeBase={`/backtest/${sid}/grade`} editHref={`/backtest/${sid}/edit?focus=rates`} addInstrument={addInstrument} shots /> : null}
    />
    </BookmarkProvider>
    </SessionGrading>
  );
}
