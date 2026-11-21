import { TagsSettings } from "@/components/settings/pages";
import { SettingsShell } from "@/components/settings/settings-shell";

export default function LabSettingsTags() {
  return (
    <SettingsShell active="tags" title="Content" description="Your tag categories and tags." wide>
      <TagsSettings />
    </SettingsShell>
  );
}
