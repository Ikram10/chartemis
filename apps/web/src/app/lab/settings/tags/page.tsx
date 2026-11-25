import type { Metadata } from "next";
import { TagLibraryEditor } from "@/components/models-next/tag-library";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabModelsProvider } from "@/lab/next-models-provider";

export const metadata: Metadata = { title: "Tags · Settings · Lab" };

export default function LabTagLibraryPage() {
  return (
    <SettingsShell active="tags" title="Tags" description="One tag library for every model. Edit in place; changes save as you go." wide hideViewMode>
      <LabModelsProvider>
        <TagLibraryEditor />
      </LabModelsProvider>
    </SettingsShell>
  );
}
