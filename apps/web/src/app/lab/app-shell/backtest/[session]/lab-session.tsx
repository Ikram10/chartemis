"use client";

import { SessionTabs } from "@/components/backtest/backtest-stats";
import { SessionActions, SessionPage } from "@/components/backtest/session-page";
import { Workbench } from "@/components/backtest/workbench";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE, labWorkbench } from "@/lab/app-shell-backtest";

// Lab trades have no trade pages: the rows are not links.
const LINKS = { addTrade: `${LAB_BT_BASE}/add-trade`, importCsv: "/lab/import", edit: `${LAB_BT_BASE}/new`, notePath: "/lab/app-shell/notebook" };

// Pretend saves: nothing is stored; Enter opens the grading lab on its sample trade (19 Nov).
const labSave = async () => ({ ok: true as const, id: "19-nov", rev: 1 });
const labUndo = async (id: unknown) => ({ ok: true as const, id: String(id), rev: 2 });

/** The shared session body with its workbench (nothing is saved). */
export function LabSession({ id }: { id: string }) {
  const workbench = labWorkbench(id);
  return (
    <SessionPage
      view={sessionView(LAB_BACKTEST, id, LAB_BT_BASE)!}
      gradesRead
      links={LINKS}
      timeZone={LAB_BACKTEST.timeZone}
      tabs={<SessionTabs base={LAB_BT_BASE} id={id} active="trades" />}
      workbench={workbench ? <Workbench data={workbench} save={labSave} undo={labUndo} gradeBase="/lab/grade" /> : null}
    />
  );
}

/** The session's actions with pretend saves (archive saves nothing; the note opens the lab's sample). */
export function LabSessionActions({ id, tab = "trades" }: { id: string; tab?: "trades" | "stats" }) {
  return (
    <SessionActions
      view={sessionView(LAB_BACKTEST, id, LAB_BT_BASE)!}
      archive={async (_id, _archived, rev) => ({ ok: true, id, rev: Number(rev) + 1 })}
      openNote={async () => ({ ok: true, id: "session" })}
      links={LINKS}
      tab={tab}
    />
  );
}
