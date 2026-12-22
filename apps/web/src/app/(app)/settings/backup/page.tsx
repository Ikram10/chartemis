import type { Metadata } from "next";
import { Suspense } from "react";
import { BackupPanel } from "@/components/settings/backup-panel";
import { ScreenshotSpace } from "@/components/settings/screenshot-space";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { PanelSkeleton } from "@/components/states";
import { loadScreenshotSpace } from "@/lib/attachments/space";
import { backupReminder } from "@/lib/backup/format";
import { loadLastBackup } from "@/lib/backup/last";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";

export const metadata: Metadata = { title: "Backup · Settings" };

export default function BackupPage() {
  return (
    <SettingsFrame active="backup" title="Backup" description="A copy of your journal that you keep yourself." variant="app">
      <Suspense fallback={<PanelSkeleton className="h-60" />}>
        <Panel />
      </Suspense>
      <Suspense fallback={<PanelSkeleton className="h-32" />}>
        <Space />
      </Suspense>
    </SettingsFrame>
  );
}

async function Space() {
  return <ScreenshotSpace space={await loadScreenshotSpace("/settings/backup")} />;
}

async function Panel() {
  const [last, saved] = await Promise.all([loadLastBackup("/settings/backup"), loadTradingSettings("/settings/backup")]);
  if (last === "unread") return <BackupPanel last="When you last backed up couldn't be read." due={false} />;
  if (!last) return <BackupPanel last="No backup yet." due />;
  const on = new Date(last).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: settingsOrEmpty(saved).timeZone });
  const reminder = backupReminder(last, new Date());
  return <BackupPanel last={reminder ? `${reminder}, on ${on}. Make a new one each week.` : `Last backup: ${on}.`} due={reminder !== null} />;
}
