"use client";

import { SessionActions, SessionPage } from "@/components/backtest/session-page";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";

// Lab trades have no trade pages: the rows are not links.
const LINKS = { addTrade: `${LAB_BT_BASE}/add-trade`, importCsv: "/lab/import", edit: `${LAB_BT_BASE}/new`, notePath: "/lab/app-shell/notebook" };

/** The shared session body (nothing is saved). */
export function LabSession({ id }: { id: string }) {
  return <SessionPage view={sessionView(LAB_BACKTEST, id, LAB_BT_BASE)!} gradesRead links={LINKS} />;
}

/** The session's actions with pretend saves (archive saves nothing; the note opens the lab's sample). */
export function LabSessionActions({ id }: { id: string }) {
  return (
    <SessionActions
      view={sessionView(LAB_BACKTEST, id, LAB_BT_BASE)!}
      archive={async (_id, _archived, rev) => ({ ok: true, id, rev: Number(rev) + 1 })}
      openNote={async () => ({ ok: true, id: "session" })}
      links={LINKS}
    />
  );
}
