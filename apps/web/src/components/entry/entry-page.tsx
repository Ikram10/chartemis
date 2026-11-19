import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import type { TradeForm } from "@/lab/trade-entry";
import { AddTrade } from "./add-trade";
import { ImportDone, ImportPreview, ImportUpload } from "./import-flow";

/** Add trade and Import lab screens (design-direction §2.5). */
export function EntryPage({ view, form }: { view: "add" | "upload" | "preview" | "first" | "done"; form?: TradeForm }) {
  const title = view === "add" ? "Add trade" : "Import trades";
  return (
    <AppShell active="trades" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">Tracking</p>
          <h1 className="type-page-title">{title}</h1>
        </div>
        {view === "add" ? <AddTrade initial={form!} /> : view === "upload" ? <ImportUpload /> : view === "done" ? <ImportDone /> : <ImportPreview first={view === "first"} />}
      </div>
    </AppShell>
  );
}
