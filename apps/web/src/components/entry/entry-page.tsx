import { ChevronDown } from "lucide-react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LAB_ENTRY_CONTEXT, type TradeForm } from "@/lab/trade-entry";
import { AddTrade } from "./add-trade";
import { ImportDone, ImportPreview, ImportUpload } from "./import-flow";

/**
 * Add trade and Import lab screens (design-direction §2.5). The header keeps the account selector
 * and the view-mode switch (§2.1), so privacy can be turned on here too.
 */
export function EntryPage({ view, form }: { view: "add" | "upload" | "preview" | "first" | "done" | "first-done"; form?: TradeForm }) {
  const title = view === "add" ? "Add trade" : "Import trades";
  return (
    <AppShell active={null} now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="type-page-title">{title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary">
              FTMO 100k · Challenge <ChevronDown aria-hidden strokeWidth={1.5} />
            </Button>
            <ViewModeSwitch />
          </div>
        </div>
        {view === "add" ? (
          <AddTrade initial={form!} context={LAB_ENTRY_CONTEXT} note="Times in UK time (Europe/London). Forex only." />
        ) : view === "upload" ? (
          <ImportUpload />
        ) : view === "done" || view === "first-done" ? (
          <ImportDone first={view === "first-done"} />
        ) : (
          <ImportPreview first={view === "first"} />
        )}
      </div>
    </AppShell>
  );
}
