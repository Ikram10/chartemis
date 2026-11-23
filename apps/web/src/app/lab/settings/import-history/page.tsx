import { ImportHistory } from "@/components/settings/pages";
import { SettingsShell } from "@/components/settings/settings-shell";

export default function LabSettingsImportHistory() {
  return (
    <SettingsShell active="import-history" title="Import history" description="Every file you imported, with what it added." wide>
      <ImportHistory />
    </SettingsShell>
  );
}
