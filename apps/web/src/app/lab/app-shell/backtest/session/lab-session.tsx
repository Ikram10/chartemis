"use client";

import { SessionPage } from "@/components/backtest/session-page";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";

const view = sessionView(LAB_BACKTEST, "mar", LAB_BT_BASE)!;

/** The shared session body with pretend actions (archive saves nothing; the note opens the lab's sample). */
export function LabSession() {
  return (
    <SessionPage
      view={view}
      gradesRead
      archive={async (_id, _archived, rev) => ({ ok: true, id: "mar", rev: Number(rev) + 1 })}
      openNote={async () => ({ ok: true, id: "session" })}
      // Lab trades have no trade pages: the rows are not links.
      links={{ addTrade: "/lab/add-trade", importCsv: "/lab/import", edit: `${LAB_BT_BASE}/new`, notePath: "/lab/app-shell/notebook" }}
    />
  );
}
