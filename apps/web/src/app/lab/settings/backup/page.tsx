"use client";

import { BackupPanel } from "@/components/settings/backup-panel";
import { ScreenshotSpace } from "@/components/settings/screenshot-space";
import { SettingsShell } from "@/components/settings/settings-shell";

export default function LabSettingsBackup() {
  return (
    <SettingsShell active="backup" title="Backup" description="A copy of your journal that you keep yourself.">
      <BackupPanel
        last="Last backup 9 days ago, on Mon 9 Nov 2026, 08:12. Make a new one each week."
        due
        download={async (everything) => ({ ok: true, at: "2026-11-18T08:00:00Z", added: everything ? 26 : 4, earlier: everything ? 0 : 22, missing: 0, bytes: everything ? 14_200_000 : 2_300_000, noted: true })}
      />
      <ScreenshotSpace space={{ count: 26, bytes: 14_200_000 }} />
    </SettingsShell>
  );
}
