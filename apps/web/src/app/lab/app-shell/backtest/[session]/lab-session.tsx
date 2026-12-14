"use client";

import { deriveEntry, parseWallTime, quickEntryForm, type QuickEntryRow } from "@chartemis/core";
import { useCallback, useMemo, useRef, useState } from "react";
import { SessionGrading } from "@/components/backtest/session-grading";
import { SessionActions, SessionPage } from "@/components/backtest/session-page";
import { Workbench } from "@/components/backtest/workbench";
import type { BacktestTrade } from "@/lib/backtest/figures";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE, labWorkbench } from "@/lab/app-shell-backtest";

// Lab trades have no trade pages: the rows are not links.
const LINKS = { addTrade: `${LAB_BT_BASE}/add-trade`, importCsv: "/lab/import", edit: `${LAB_BT_BASE}/new`, notePath: "/lab/app-shell/notebook", compareBase: `${LAB_BT_BASE}/compare` };

const labUndo = async (id: unknown) => ({ ok: true as const, id: String(id), rev: 2 });
// Q192: pretend removal; nothing is stored, so the row stays after a refresh.
const labRemove = async (id: unknown) => ({ ok: true as const, id: String(id), rev: 2 });
const labAddInstrument = async () => ({ ok: false as const, message: "Lab: nothing is saved. In the app, the instrument joins your list and the row switches to it." });

/** The shared session body with its workbench (nothing is saved). */
/** `gradingOpen`: the drawer starts open on trade #15 (the lab route `/grading`, for its capture). */
/** `milestoneTrades`: the strip reads its sample milestone at this count (the lab route `/milestone`). */
export function LabSession({ id, gradingOpen = false, milestoneTrades }: { id: string; gradingOpen?: boolean; milestoneTrades?: number }) {
  const workbench = useMemo(() => labWorkbench(id), [id]);
  const [addedTrades, setAddedTrades] = useState<readonly BacktestTrade[]>([]);
  const pendingTrade = useRef<BacktestTrade | null>(null);

  const flushPending = useCallback(() => {
    const next = pendingTrade.current;
    if (!next) return;
    pendingTrade.current = null;
    setAddedTrades((prev) => [...prev, next]);
  }, []);

  const data = useMemo(() => {
    if (!addedTrades.length) return LAB_BACKTEST_SESSIONS;
    return {
      ...LAB_BACKTEST_SESSIONS,
      sessions: LAB_BACKTEST_SESSIONS.sessions.map((s) => (s.id === id ? { ...s, hasTrades: true } : s)),
      trades: [...LAB_BACKTEST_SESSIONS.trades, ...addedTrades],
    };
  }, [addedTrades, id]);

  const labSave = async (_sessionId: unknown, rawRow: unknown) => {
    const row = rawRow as QuickEntryRow & { symbol?: string };
    const instrument = workbench?.instruments.find((i) => i.symbol === row.symbol) ?? workbench?.instruments[0];
    if (workbench && instrument) {
      const zone = workbench.chartZone ?? workbench.settings.timeZone;
      const q = quickEntryForm(row, workbench.sizing, {
        instrument,
        accountCurrency: workbench.accountCurrency,
        balance: workbench.baseBalance,
      });
      const derived = q.form
        ? deriveEntry(q.form, {
            accountCurrency: workbench.accountCurrency,
            settings: workbench.settings,
            rates: workbench.sizing.rates,
            readZone: zone,
          })
        : null;
      const closed = parseWallTime(row.closeTime, zone);
      if (derived?.openedAt && closed.ok) {
        const nextN = data.trades.filter((t) => t.session === id).length + 1;
        const created: BacktestTrade = {
          id: `lab-entry-${nextN}`,
          side: "backtest",
          session: id,
          n: nextN,
          symbol: instrument.symbol,
          direction: row.direction,
          openedAt: derived.openedAt.toISOString(),
          closedAt: closed.at.toISOString(),
          r: derived.r && derived.r.kind === "ok" ? derived.r.r : null,
          snapshot: null,
          exitReason: row.exitReason ?? null,
        };
        pendingTrade.current = created;
      }
    }
    return { ok: true as const, id: "19-nov", rev: 1 };
  };

  return (
    // Enter on the row and "Grade #N" open the grading drawer on the lab's sample trade (V1.2 P1).
    <SessionGrading session={id} lab initial={gradingOpen ? { id: "lab", label: "the sample trade" } : undefined}>
      <SessionPage
        view={sessionView(data, id, LAB_BT_BASE)!}
        gradesRead
        links={LINKS}
        remove={labRemove}
        milestoneTrades={milestoneTrades}
        timeZone={data.timeZone}
        workbench={
          workbench ? (
            <Workbench
              data={workbench}
              save={labSave}
              undo={labUndo}
              gradeBase="/lab/grade"
              editHref="/lab/app-shell/backtest/new?accounts=gbp"
              addInstrument={labAddInstrument}
              onRefresh={flushPending}
            />
          ) : null
        }
      />
    </SessionGrading>
  );
}

/** The session's actions with pretend saves (archive saves nothing; the note opens the lab's sample). */
export function LabSessionActions({ id }: { id: string }) {
  return (
    <SessionActions
      view={sessionView(LAB_BACKTEST_SESSIONS, id, LAB_BT_BASE)!}
      archive={async (_id, _archived, rev) => ({ ok: true, id, rev: Number(rev) + 1 })}
      openNote={async () => ({ ok: true, id: "session" })}
      links={LINKS}
    />
  );
}
