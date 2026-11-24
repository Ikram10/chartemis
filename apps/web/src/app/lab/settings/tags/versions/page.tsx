import { TagsSettings } from "@/components/settings/pages";
import { SettingsShell } from "@/components/settings/settings-shell";
import { labTaxonomyVersions } from "@/lab/taxonomy-editing-data";

export default function LabSettingsTagVersions() {
  return (
    <SettingsShell active="tags" title="Tags" description="Your tag categories and tags, with each playbook description." wide>
      <TagsSettings tab="versions" versions={labTaxonomyVersions()} />
    </SettingsShell>
  );
}
