"use client";

import { SessionGrading } from "@/components/backtest/session-grading";
import { SessionActions, SessionPage } from "@/components/backtest/session-page";
import { Workbench } from "@/components/backtest/workbench";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE, labWorkbench } from "@/lab/app-shell-backtest";

// Lab trades have no trade pages: the rows are not links.
const LINKS = { addTrade: `${LAB_BT_BASE}/add-trade`, importCsv: "/lab/import", edit: `${LAB_BT_BASE}/new`, notePath: "/lab/app-shell/notebook", compareBase: `${LAB_BT_BASE}/compare` };

// Pretend saves: nothing is stored; Enter opens the grading drawer on the lab's sample trade (19 Nov).
const labSave = async () => ({ ok: true as const, id: "19-nov", rev: 1 });
const labUndo = async (id: unknown) => ({ ok: true as const, id: String(id), rev: 2 });
// Q192: pretend removal; nothing is stored, so the row stays after a refresh.
const labRemove = async (id: unknown) => ({ ok: true as const, id: String(id), rev: 2 });
const labAddInstrument = async () => ({ ok: false as const, message: "Lab: nothing is saved. In the app, the instrument joins your list and the row switches to it." });

/** The shared session body with its workbench (nothing is saved). */
/** `gradingOpen`: the drawer starts open on trade #15 (the lab route `/grading`, for its capture). */
/** `milestoneTrades`: the strip reads its sample milestone at this count (the lab route `/milestone`). */
export function LabSession({ id, gradingOpen = false, milestoneTrades }: { id: string; gradingOpen?: boolean; milestoneTrades?: number }) {
  const workbench = labWorkbench(id);
  return (
    // Enter on the row and "Grade #N" open the grading drawer on the lab's sample trade (V1.2 P1).
    <SessionGrading session={id} lab initial={gradingOpen ? { id: "lab", label: "the sample trade" } : undefined}>
    <SessionPage
      view={sessionView(LAB_BACKTEST_SESSIONS, id, LAB_BT_BASE)!}
      gradesRead
      links={LINKS}
      remove={labRemove}
      milestoneTrades={milestoneTrades}
      timeZone={LAB_BACKTEST_SESSIONS.timeZone}
      workbench={workbench ? <Workbench data={workbench} save={labSave} undo={labUndo} gradeBase="/lab/grade" editHref="/lab/app-shell/backtest/new?accounts=gbp" addInstrument={labAddInstrument} /> : null}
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
