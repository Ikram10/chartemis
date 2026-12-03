import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { SessionPage } from "@/components/backtest/session-page";
import { setSessionArchived } from "@/lib/backtest/actions";
import { loadBacktest } from "@/lib/backtest/data";
import { isUuid } from "@/lib/backtest/input";
import { openSessionNote } from "@/lib/notebook/actions";
import { sessionView } from "@/lib/backtest/view";

export const metadata: Metadata = { title: "Session · Backtesting" };

/** A session (Phase 6B-i); the body is `SessionPage`, shared with the lab twin. */
export default function SessionRoute({ params }: PageProps<"/backtest/[session]">) {
  return (
    <BacktestFrame title="Session" active="session" collapsed>
      <Suspense fallback={<div aria-busy className="card-surface h-[520px]"><span className="sr-only">Loading the session</span></div>}>
        <Session params={params} />
      </Suspense>
    </BacktestFrame>
  );
}

async function Session({ params }: { params: PageProps<"/backtest/[session]">["params"] }) {
  const { session: id } = await params;
  if (!isUuid(id)) notFound();
  const data = await loadBacktest(`/backtest/${id}`);
  const view = sessionView(data, id);
  if (!view) notFound();
  const sid = view.session.id;
  return (
    <SessionPage
      view={view}
      gradesRead={data.gradesRead}
      archive={setSessionArchived}
      openNote={openSessionNote}
      links={{ addTrade: `/add-trade?session=${sid}`, importCsv: `/import?session=${sid}`, edit: `/backtest/${sid}/edit`, tradeBase: "/trades" }}
    />
  );
}
