"use client";

import { deriveEntry, parseWallTime, quickEntryForm, type BacktestBookmark, type QuickEntryRow } from "@chartemis/core";
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SessionGrading } from "@/components/backtest/session-grading";
import { SessionActions, SessionPage } from "@/components/backtest/session-page";
import { Workbench } from "@/components/backtest/workbench";
import type { BacktestTrade } from "@/lib/backtest/figures";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BOOKMARK, LAB_BT_BASE, labWorkbench } from "@/lab/app-shell-backtest";
import { BookmarkStrip, type BookmarkMoveOffer } from "@/components/backtest/bookmark-strip";
import type { EntryRowResume } from "@/components/backtest/entry-row";

// Lab trades have no trade pages: the rows are not links.
const LINKS = { addTrade: `${LAB_BT_BASE}/add-trade`, importCsv: "/lab/import", edit: `${LAB_BT_BASE}/new`, notePath: "/lab/app-shell/notebook", compareBase: `${LAB_BT_BASE}/compare` };

const noSubscribe = () => () => {};
let sampleSaved: string | null = null;
const labSavedAt = () => (sampleSaved ??= new Date(Date.now() - 2 * 86_400_000 - 3_600_000).toISOString());

const labUndo = async (id: unknown) => ({ ok: true as const, id: String(id), rev: 2 });
// Q192: pretend removal; nothing is stored, so the row stays after a refresh.
const labRemove = async (id: unknown) => ({ ok: true as const, id: String(id), rev: 2 });
const labAddInstrument = async () => ({ ok: false as const, message: "Lab: nothing is saved. In the app, the instrument joins your list and the row switches to it." });

/** The shared session body with its workbench (nothing is saved). */
/** `gradingOpen`: the drawer starts open on trade #15 (the lab route `/grading`, for its capture). */
/** `milestoneTrades`: the strip reads its sample milestone at this count (the lab route `/milestone`). */
/** `bookmark`: the session starts with the sample replay bookmark (N06, `/bookmark`); `archived` shows it read only (`/archived`). */
export function LabSession({ id, gradingOpen = false, milestoneTrades, bookmark: withBookmark = false, archived = false }: { id: string; gradingOpen?: boolean; milestoneTrades?: number; bookmark?: boolean; archived?: boolean }) {
  const workbench = useMemo(() => labWorkbench(id), [id]);
  // N06: the lab keeps the bookmark in memory only; a reload starts again.
  const [bookmark, setBookmark] = useState<BacktestBookmark | null>(withBookmark ? LAB_BOOKMARK : null);
  // The sample was saved two days ago, read in the browser only (a prerendered page can't read the clock).
  const sampleSavedAt = useSyncExternalStore(noSubscribe, labSavedAt, () => null);
  const [savedNow, setSavedAt] = useState<string | null>(null);
  const savedAt = savedNow ?? (withBookmark ? sampleSavedAt : null);
  const [resume, setResume] = useState<EntryRowResume | null>(null);
  const [moveOffer, setMoveOffer] = useState<BookmarkMoveOffer | null>(null);
  const rowZone = workbench ? (workbench.chartZone ?? workbench.settings.timeZone) : LAB_BACKTEST_SESSIONS.timeZone;
  const [addedTrades, setAddedTrades] = useState<readonly BacktestTrade[]>([]);
  const pendingTrade = useRef<BacktestTrade | null>(null);

  const flushPending = useCallback(() => {
    const next = pendingTrade.current;
    if (!next) return;
    pendingTrade.current = null;
    setAddedTrades((prev) => [...prev, next]);
  }, []);

  const data = useMemo(() => {
    if (!addedTrades.length && !archived) return LAB_BACKTEST_SESSIONS;
    return {
      ...LAB_BACKTEST_SESSIONS,
      sessions: LAB_BACKTEST_SESSIONS.sessions.map((s) => (s.id === id ? { ...s, hasTrades: s.hasTrades || addedTrades.length > 0, archived: s.archived || archived } : s)),
      trades: [...LAB_BACKTEST_SESSIONS.trades, ...addedTrades],
    };
  }, [addedTrades, id, archived]);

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
        bookmark={
          <BookmarkStrip
            bookmark={bookmark}
            savedAt={savedAt}
            archived={archived}
            rowZone={rowZone}
            instruments={(workbench?.instruments ?? []).map((i) => ({ symbol: i.symbol, label: i.label }))}
            onResume={(row) => setResume((r) => ({ n: (r?.n ?? 0) + 1, date: row.date, open: row.open, symbol: row.symbol }))}
            onSave={async (b) => {
              setBookmark(b);
              setSavedAt(new Date().toISOString());
              return { ok: true };
            }}
            moveOffer={moveOffer}
            onDismissMove={() => setMoveOffer(null)}
          />
        }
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
              resume={resume}
              onSaved={(saved) => setMoveOffer({ at: saved.closeAt, symbol: saved.symbol })}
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
