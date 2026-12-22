import { PanelSkeleton } from "@/components/states";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { SessionForm } from "@/components/backtest/session-form";
import { saveSession } from "@/lib/backtest/actions";
import { loadBacktest } from "@/lib/backtest/data";
import { isUuid } from "@/lib/backtest/input";
import { formValuesOf } from "@/lib/backtest/view";

export const metadata: Metadata = { title: "Edit session · Backtesting" };

/** Edit a session (Phase 6B). An archived one is read only: restore it first. Once it has trades, its model and account are locked. */
export default function EditSessionRoute({ params, searchParams }: PageProps<"/backtest/[session]/edit">) {
  return (
    <BacktestFrame title="Edit session" active="session" unit={false}>
      <Suspense fallback={<PanelSkeleton shape="form" label="Loading the form" className="h-[640px] w-full max-w-[720px]" />}>
        <Form params={params} searchParams={searchParams} />
      </Suspense>
    </BacktestFrame>
  );
}

async function Form({ params, searchParams }: Pick<PageProps<"/backtest/[session]/edit">, "params" | "searchParams">) {
  const { session: id } = await params;
  const focus = (await searchParams).focus;
  const focusRates = focus === "rates";
  const focusZone = focus === "zone";
  if (!isUuid(id)) notFound();
  const data = await loadBacktest(`/backtest/${id}/edit`);
  const s = data.sessions.find((x) => x.id === id);
  if (!s || s.archived) notFound();
  // The session's own account and model stay listed, even if archived since.
  const accounts = data.accounts.filter((a) => a.active || a.id === s.accountId);
  const models = data.models.filter((m) => !m.archived || m.id === s.modelId);
  return (
    <SessionForm
      mode="edit"
      id={s.id}
      rev={s.rev}
      initial={formValuesOf(s)}
      accounts={accounts}
      models={models}
      locked={s.hasTrades}
      yourRiskPct={data.yourRiskPct}
      instruments={data.instruments}
      yourZone={data.timeZone}
      cancelHref={`/backtest/${s.id}`}
      save={saveSession}
      doneBase="/backtest"
      focusRates={focusRates}
      focusZone={focusZone}
    />
  );
}
