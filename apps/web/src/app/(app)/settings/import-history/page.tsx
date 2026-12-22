import { PanelSkeleton } from "@/components/states";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportHistoryList } from "@/components/settings/import-history-list";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { loadImports } from "@/lib/imports/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";

export const metadata: Metadata = { title: "Import history · Settings" };

export default function ImportHistoryPage() {
  return (
    <SettingsFrame active="import-history" title="Import history" description="Newest first. Only the newest import can be undone, so later imports never lose what they built on." variant="app">
      <Suspense fallback={<PanelSkeleton className="h-40" />}>
        <List />
      </Suspense>
    </SettingsFrame>
  );
}

async function List() {
  const [rows, saved] = await Promise.all([loadImports("/settings/import-history"), loadTradingSettings("/settings/import-history")]);
  return <ImportHistoryList rows={rows} timeZone={settingsOrEmpty(saved).timeZone} />;
}
