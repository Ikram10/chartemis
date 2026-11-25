import { diffForDocs, taxonomyDiff, taxonomyVersionTitle } from "@chartemis/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { TagsSkeleton } from "@/components/settings/tags-skeleton";
import { TaxonomyVersionDetail } from "@/components/settings/taxonomy-versions";
import { loadTaxonomyVersion } from "@/lib/taxonomy/data";

type Props = PageProps<"/settings/tags/versions/[number]">;

const numberOf = (raw: string) => (/^[1-9]\d{0,5}$/.test(raw) ? Number(raw) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = numberOf((await params).number);
  return { title: n ? `Tags version ${n} · Settings` : "Tags · Settings" };
}

/** One published taxonomy version, read only, with its diff against the version it came from (Phase 3C-ii). */
export default function TagVersionPage({ params }: Props) {
  return (
    <SettingsFrame active="tags" title="Tags" description="One version of your tags, read only." variant="app" wide>
      <Suspense fallback={<TagsSkeleton />}>
        <Version params={params} />
      </Suspense>
    </SettingsFrame>
  );
}

async function Version({ params }: Pick<Props, "params">) {
  const n = numberOf((await params).number);
  if (n === null) notFound();
  const found = await loadTaxonomyVersion(n);
  if (!found) notFound();
  const { data, version, content, parent } = found;
  const lines = parent ? taxonomyDiff(parent.content, content) : [];
  return (
    <TaxonomyVersionDetail
      basePath="/settings/tags"
      number={version.number}
      label={version.label}
      published={version.published}
      changeNote={version.changeNote}
      current={version.id === data.current.id}
      content={content}
      compare={parent ? { from: parent.version.label, lines, markdown: diffForDocs(taxonomyVersionTitle(parent.version.number, version.number), lines) } : null}
    />
  );
}
