import { SettingsShell } from "@/components/settings/settings-shell";
import { TaxonomyEditor } from "@/components/settings/taxonomy-editor";
import { labTaxonomyEditorProps } from "@/lab/taxonomy-editing-data";

export default function LabSettingsTagsPublish() {
  return (
    <SettingsShell active="tags" title="Tags" description="Sample draft of your tag categories and tags. Lab preview: nothing is saved." wide>
      <TaxonomyEditor {...labTaxonomyEditorProps("sample", true)} />
    </SettingsShell>
  );
}
