import { notFound } from "next/navigation";
import { SettingsShell } from "@/components/settings/settings-shell";
import { TaxonomyVersionDetail } from "@/components/settings/taxonomy-versions";
import { labTaxonomyVersion } from "@/lab/taxonomy-editing-data";

export function generateStaticParams() {
  return [{ number: "1" }, { number: "2" }];
}

export default async function LabSettingsTagVersion({ params }: PageProps<"/lab/settings/tags/versions/[number]">) {
  const { number } = await params;
  const detail = /^\d+$/.test(number) ? labTaxonomyVersion(Number(number)) : null;
  if (!detail) notFound();
  return (
    <SettingsShell active="tags" title="Tags" description="One taxonomy version, read only." wide>
      <TaxonomyVersionDetail {...detail} />
    </SettingsShell>
  );
}
