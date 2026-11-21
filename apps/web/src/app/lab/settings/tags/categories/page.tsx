import { TagsSettings } from "@/components/settings/pages";
import { SettingsShell } from "@/components/settings/settings-shell";

export default function LabSettingsTagCategories() {
  return (
    <SettingsShell active="tags" title="Tags" description="Your tag categories and tags, with each playbook description." wide>
      <TagsSettings tab="categories" />
    </SettingsShell>
  );
}
