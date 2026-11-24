import { SettingsShell } from "@/components/settings/settings-shell";
import { TaxonomyEditor } from "@/components/settings/taxonomy-editor";
import { labTaxonomyEditorProps } from "@/lab/taxonomy-editing-data";

export default function LabSettingsTagsRefused() {
  return (
    <SettingsShell active="tags" title="Tags" description="A draft publishing would refuse. Lab preview: nothing is saved." wide>
      <TaxonomyEditor {...labTaxonomyEditorProps("refused")} />
    </SettingsShell>
  );
}
