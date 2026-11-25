import { TagsSettings } from "@/components/settings/pages";
import { SettingsShell } from "@/components/settings/settings-shell";

/** The Tags tab while a draft is open: Edit tags reads "Continue draft". */
export default function LabSettingsTagsDraftOpen() {
  return (
    <SettingsShell active="tags" title="Tags" description="Your tag categories and tags, with each playbook description." wide>
      <TagsSettings tab="tags" draftOpen />
    </SettingsShell>
  );
}
