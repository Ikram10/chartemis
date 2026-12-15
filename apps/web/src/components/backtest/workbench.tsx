"use client";

import type { QuickEntryRow } from "@chartemis/core";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { QuickTradeResult } from "@/lib/backtest/actions";
import type { WorkbenchData } from "@/lib/backtest/workbench";
import { balanceBefore } from "@/lib/grading/equity";
import { APP_ATTACHMENTS } from "@/components/attachments/app-backend";
import type { AddInstrumentResult } from "@/lib/settings/actions";
import { AddInstrumentDialog } from "./add-instrument";
import { useSessionGrading } from "./session-grading";
import { Button } from "@/components/ui/button";
import { EntryRow, type EntryRowPersist, type EntryRowResume } from "./entry-row";

/**
 * The session's workbench (Phase 6B-ii): the quick-entry row on the session's account, sizing each
 * trade on the session's running balance just before it opens (Q190). Enter saves and opens the trade's grading
 * (`gradeBase`/<id>), which comes back here; Shift+Enter saves it to grade later, with Undo; Esc clears the row (Q191).
 */
export function Workbench({
  data,
  save,
  undo,
  gradeBase,
  editHref,
  addInstrument,
  shots = false,
  onRefresh,
  resume = null,
  onSaved,
}: {
  data: WorkbenchData;
  save: (sessionId: unknown, row: unknown, id: unknown) => Promise<QuickTradeResult>;
  undo: (id: unknown, rev: unknown) => Promise<QuickTradeResult>;
  /** "/backtest/<session>/grade" (the app) or the lab's grading page. */
  gradeBase: string;
  /** Edit session, opened on its rates: the way out when an instrument has no rate (V1.2 P0-4). */
  editHref?: string;
  /** Adds an instrument to your saved list (V1.2 P1). */
  addInstrument?: (row: unknown) => Promise<AddInstrumentResult>;
  /** A pasted screenshot uploads onto the saved trade (the app; the lab uploads nothing). */
  shots?: boolean;
  /** Optional lab refresh hook invoked in the same tick as `grade()` after a save. */
  onRefresh?: () => void;
  /** The session's bookmark resumed into the row (N06). */
  resume?: EntryRowResume | null;
  /** A trade saved on the row: its pair and close (the bookmark offers to move there, N06). */
  onSaved?: (saved: { readonly symbol: string; readonly closeAt: string }) => void;
}) {
  const router = useRouter();
  // V1.2 P1: on a session page with the grading drawer, Enter grades in place.
  const grading = useSessionGrading();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  // Each opening starts a fresh form; closing returns focus to what opened it (ux-review V1.2 P1).
  const [addKey, setAddKey] = useState(0);
  const opener = useRef<HTMLElement | null>(null);
  const openAdd = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAddKey((k) => k + 1);
    setAdding(true);
  };
  const dialog = addInstrument ? (
    <AddInstrumentDialog
      key={addKey}
      open={adding}
      returnFocus={opener}
      accountCurrency={data.accountCurrency}
      taken={data.instruments.map((i) => i.symbol)}
      add={addInstrument}
      onClose={(symbol) => {
        setAdding(false);
        if (symbol) {
          setAdded(symbol);
          router.refresh();
        }
      }}
    />
  ) : null;
  // Kept in a ref so a new callback never rebuilds the row's persist (and its pending save).
  const savedHook = useRef(onSaved);
  useEffect(() => {
    savedHook.current = onSaved;
  });
  const persist = useMemo<EntryRowPersist>(
    () => ({
      save: (symbol: string, row: QuickEntryRow, id: string) => save(data.sessionId, { symbol, ...row, chartZone: data.chartZone }, id),
      undo: (id: string, rev: number) => undo(id, rev),
      grade: (id: string) => (grading ? grading.open(id, "the trade just saved") : router.push(`${gradeBase}/${id}` as Route)),
      gradeInPlace: !!grading,
      setGradePending: grading?.setGradePending,
      maskResults: grading?.resultsHiddenOpen,
      refresh: () => (onRefresh ? onRefresh() : router.refresh()),
      dateKey: `chartemis-backtest-date:${data.sessionId}`,
      onSaved: (saved) => savedHook.current?.(saved),
      ...(shots
        ? {
            attach: async (tradeId: string, file: File) => {
              // The row never displays a preview. Grading lists it only after Show or Reveal.
              const res = await APP_ATTACHMENTS.upload({ kind: "trade", id: tradeId }, file, { veiled: true });
              return res.ok ? ({ ok: true } as const) : ({ ok: false, message: res.message } as const);
            },
          }
        : {}),
    }),
    [data.sessionId, data.chartZone, save, undo, gradeBase, router, shots, grading, onRefresh],
  );
  if (data.blocked) {
    return (
      <section className="card-surface flex flex-col items-start gap-2 p-5">
        <h2 className="type-card-title">Next trade</h2>
        <p className="type-label text-warn">{data.blocked}</p>
        {data.needsInstrument && addInstrument ? (
          <Button type="button" variant="outline" size="sm" onClick={openAdd}>
            Add an instrument
          </Button>
        ) : null}
        {dialog}
      </section>
    );
  }
  return (
    <>
    {dialog}
    <EntryRow
      startDate={data.startDate}
      sizing={data.sizing}
      balanceAt={(at) => {
        // In cents, as the save sizes and stores it (Q190).
        const b = Math.round(balanceBefore(data.baseBalance, data.events, at) * 100) / 100;
        return b > 0 ? b : null;
      }}
      riskCapPct={data.riskCapPct}
      instruments={data.instruments}
      defaultSymbol={data.defaultSymbol}
      settings={data.settings}
      accountCurrency={data.accountCurrency}
      moneySymbol={data.moneySymbol}
      sessionRange={data.range}
      stopDistances={data.stopDistances}
      persist={persist}
      editHref={editHref}
      chartZone={data.chartZone}
      onAddInstrument={addInstrument ? openAdd : undefined}
      zoneHref={editHref ? editHref.replace("focus=rates", "focus=zone") : undefined}
      preferSymbol={added}
      opens={data.opens}
      resume={resume}
    />
    </>
  );
}
