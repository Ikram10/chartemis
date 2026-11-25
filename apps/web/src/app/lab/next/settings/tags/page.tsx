import type { Metadata } from "next";
import { TagLibraryEditor } from "@/components/models-next/tag-library";
import { SettingsShell } from "@/components/settings/settings-shell";

export const metadata: Metadata = { title: "Tags · 3R lab" };

export default function NextTagLibraryPage() {
  return (
    <SettingsShell active="tags" title="Tags" description="One tag library for every model. Edit in place; nothing to publish." wide hideViewMode>
      <TagLibraryEditor />
    </SettingsShell>
  );
}
