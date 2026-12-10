"use client";

import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { NotebookFrame, WEEKLY_FOLDER, type FolderActions, type NotebookView } from "@/components/notebook/live-notebook";
import { DayPane, NoNoteOpen, OwnNotePane, RecapPane, TradeNotePane, type NoteActions, type SaveDayAction } from "@/components/notebook/note-panes";
import { TemplatesManager, type TemplateActions } from "@/components/notebook/templates-manager";
import { AttachmentBackendProvider } from "@/components/attachments/backend-context";
import { AppShell } from "@/components/shell/app-shell";
import { LAB_ATTACHMENTS } from "@/lab/lab-attachments";
import { LiveStrategyTab } from "@/components/trade/live-strategy";
import { labLiveTrade } from "@/lab/app-shell-trade";
import { Button } from "@/components/ui/button";
import { FileText } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LAB_DAY_18, LAB_DAY_19, LAB_NB_FOLDERS, LAB_NB_NOTES, LAB_NOTEBOOK, LAB_TRADE_16, LAB_TRADE_19, type LabNotebookView } from "@/lab/app-shell-notebook";
import { FTMO_ACCOUNT } from "@/lab/settings-data";


// The lab pretends to save: each call succeeds with the next rev, and nothing is kept.
const ok = async (_id: string, rev: number) => ({ ok: true as const, rev: rev + 1 });
const created = async () => ({ ok: true as const, id: "00000000-0000-4000-a000-000000000099" });
const NOTE_ACTIONS: NoteActions = { saveNote: ok, setFavorite: (id, _f, rev) => ok(id, rev), setTrashed: (id, _t, rev) => ok(id, rev), deleteNote: (id, rev) => ok(id, rev) };
const FOLDER_ACTIONS: FolderActions = { createFolder: created, createNote: created, saveFolder: ok, deleteFolder: ok, emptyTrash: async () => ({ ok: true, rev: 1 }) };
const TEMPLATE_ACTIONS: TemplateActions = { createTemplate: created, addOffer: created, saveTemplate: ok, deleteTemplate: ok, saveFolder: ok };
const saveDay: SaveDayAction = async (_day, rev) => ({ ok: true, rev: rev + 1 });

// 16 Nov's trade has two sample screenshots; nothing is uploaded in the lab.
const LAB_FILES = LAB_ATTACHMENTS;

const trade = LAB_NB_FOLDERS[0]!;
const day = LAB_NB_FOLDERS[1]!;
const ofDay = (d: string) => LAB_NOTEBOOK.trades.filter((t) => t.closedAt?.startsWith(d));

export function LabNotebook({ view }: { view: LabNotebookView }) {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const header = (title: string) => <PageHeader title={title} soon dateRange="" account={title === "Templates" ? null : <AccountSelector accounts={options} value="all" />} viewMode={title === "Templates" ? null : <ViewModeSwitch currency="USD" />}
      actions={
        title === "Templates" ? undefined : (
          <div className="flex justify-end">
            <Button variant="secondary">
              <FileText aria-hidden strokeWidth={1.5} /> Templates
            </Button>
          </div>
        )
      }
    />;
  if (view === "templates") {
    return (
      <AppShell active="notebook" variant="app" now={LAB_NOW}>
        <div className="flex flex-col gap-6">
          {header("Templates")}
          <TemplatesManager templates={LAB_NOTEBOOK.templates} offers={LAB_NOTEBOOK.offers} folders={LAB_NOTEBOOK.folders} actions={TEMPLATE_ACTIONS} />
        </div>
      </AppShell>
    );
  }
  const frame: Record<Exclude<LabNotebookView, "templates">, { view: NotebookView; pane: React.ReactNode }> = {
    trade: {
      view: { kind: "trade", id: LAB_TRADE_16.id },
      pane: (
        <TradeNotePane
          trade={LAB_TRADE_16}
          currency="USD"
          timeZone="Europe/London"
          note={LAB_NB_NOTES[0]!}
          folderId={trade.id}
          templates={LAB_NOTEBOOK.templates}
          defaultTemplateId={trade.defaultTemplateId}
          actions={NOTE_ACTIONS}
          grade={<LiveStrategyTab trade={labLiveTrade("16-nov")!} gradeHref="/lab/grade" modelHref="/lab/models/slq" />}
        />
      ),
    },
    "trade-empty": {
      view: { kind: "trade", id: LAB_TRADE_19.id },
      pane: <TradeNotePane trade={LAB_TRADE_19} currency="USD" timeZone="Europe/London" note={null} folderId={trade.id} templates={LAB_NOTEBOOK.templates} defaultTemplateId={null} actions={NOTE_ACTIONS} />,
    },
    note: { view: { kind: "note", id: LAB_NB_NOTES[1]!.id }, pane: <OwnNotePane note={LAB_NB_NOTES[1]!} folders={LAB_NOTEBOOK.folders} templates={LAB_NOTEBOOK.templates} actions={NOTE_ACTIONS} /> },
    session: { view: { kind: "note", id: LAB_NB_NOTES[3]!.id }, pane: <OwnNotePane note={LAB_NB_NOTES[3]!} folders={LAB_NOTEBOOK.folders} templates={LAB_NOTEBOOK.templates} actions={NOTE_ACTIONS} sessionHref="/lab/app-shell/backtest/mar" /> },
    trash: { view: { kind: "note", id: LAB_NB_NOTES[2]!.id }, pane: <OwnNotePane note={LAB_NB_NOTES[2]!} folders={LAB_NOTEBOOK.folders} templates={LAB_NOTEBOOK.templates} actions={NOTE_ACTIONS} /> },
    day: {
      view: { kind: "day", day: "2026-11-19" },
      pane: <DayPane entry={LAB_DAY_19} today="2026-11-19" trades={ofDay("2026-11-19")} templates={LAB_NOTEBOOK.templates} defaultTemplateId={day.defaultTemplateId} saveDay={saveDay} noSettings={false} breakevenR={LAB_NOTEBOOK.dayBreakevenR} />,
    },
    weekly: { view: { kind: "folder", key: WEEKLY_FOLDER }, pane: <NoNoteOpen empty={false} folderName="Weekly reviews" /> },
    recap: { view: { kind: "recap", day: "2026-11-18" }, pane: <RecapPane entry={LAB_DAY_18} today="2026-11-19" trades={ofDay("2026-11-18")} breakevenR={LAB_NOTEBOOK.dayBreakevenR} /> },
  };
  const f = frame[view];
  return (
    <AttachmentBackendProvider backend={LAB_FILES}>
      <AppShell active="notebook" variant="app" now={LAB_NOW}>
        <div className="flex flex-col gap-6">
          {header("Notebook")}
          <NotebookFrame data={LAB_NOTEBOOK} view={f.view} actions={FOLDER_ACTIONS}>
            {f.pane}
          </NotebookFrame>
        </div>
      </AppShell>
    </AttachmentBackendProvider>
  );
}
