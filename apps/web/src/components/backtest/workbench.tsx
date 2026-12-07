"use client";

import type { QuickEntryRow } from "@chartemis/core";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import type { QuickTradeResult } from "@/lib/backtest/actions";
import type { WorkbenchData } from "@/lib/backtest/workbench";
import { balanceBefore } from "@/lib/grading/equity";
import { EntryRow, type EntryRowPersist } from "./entry-row";

/**
 * The session's workbench (Phase 6B-ii): the quick-entry row on the session's account, sizing each
 * trade on the balance just before it opens (Q183). Enter saves and opens the trade's grading
 * (`gradeBase`/<id>), which comes back here; Esc saves it to grade later, with Undo.
 */
export function Workbench({
  data,
  save,
  undo,
  gradeBase,
  editHref,
}: {
  data: WorkbenchData;
  save: (sessionId: unknown, row: unknown, id: unknown) => Promise<QuickTradeResult>;
  undo: (id: unknown, rev: unknown) => Promise<QuickTradeResult>;
  /** "/backtest/<session>/grade" (the app) or the lab's grading page. */
  gradeBase: string;
  /** Edit session, opened on its rates: the way out when an instrument has no rate (V1.2 P0-4). */
  editHref?: string;
}) {
  const router = useRouter();
  const persist = useMemo<EntryRowPersist>(
    () => ({
      save: (symbol: string, row: QuickEntryRow, id: string) => save(data.sessionId, { symbol, ...row }, id),
      undo: (id: string, rev: number) => undo(id, rev),
      grade: (id: string) => router.push(`${gradeBase}/${id}` as Route),
      refresh: () => router.refresh(),
      dateKey: `chartemis-backtest-date:${data.sessionId}`,
    }),
    [data.sessionId, save, undo, gradeBase, router],
  );
  if (data.blocked) {
    return (
      <section className="card-surface flex flex-col gap-2 p-5">
        <h2 className="type-card-title">Next trade</h2>
        <p className="type-label text-ochre">{data.blocked}</p>
      </section>
    );
  }
  return (
    <EntryRow
      startDate={data.startDate}
      sizing={data.sizing}
      balanceAt={(at) => {
        const b = balanceBefore(data.baseBalance, data.events, at);
        return b > 0 ? b : null;
      }}
      riskCapPct={data.riskCapPct}
      instruments={data.instruments}
      defaultSymbol={data.defaultSymbol}
      settings={data.settings}
      accountCurrency={data.accountCurrency}
      moneySymbol={data.moneySymbol}
      sessionRange={data.range}
      persist={persist}
      editHref={editHref}
    />
  );
}
