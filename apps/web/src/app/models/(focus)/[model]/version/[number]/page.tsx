import { diffForDocs, MODEL_LABELS, versionDiff, versionLabel, versionTitle } from "@chartemis/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModelsEditFrame } from "@/components/models/models-edit-page";
import { ModelTabSkeleton } from "@/components/models/skeletons";
import { VersionDetail } from "@/components/models/version-detail";
import { AppShell } from "@/components/shell/app-shell";
import { loadVersionFor } from "@/lib/models/data";
import { isModelSlug, modelOfSlug } from "@/lib/models/slugs";

type Props = PageProps<"/models/[model]/version/[number]">;

const numberOf = (raw: string) => (/^[1-9]\d{0,5}$/.test(raw) ? Number(raw) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { model, number } = await params;
  const n = numberOf(number);
  return { title: isModelSlug(model) && n ? `${MODEL_LABELS[modelOfSlug(model)]} version ${n} · Models` : "Models" };
}

/** One published version, read only, with its diff against the version it came from (Phase 3C-i). The frame draws at once. */
export default function ModelVersionPage({ params, searchParams }: Props) {
  return (
    <AppShell active="strategies" variant="app">
      <ModelsEditFrame>
        <Suspense fallback={<ModelTabSkeleton tab="versions" />}>
          <Version params={params} searchParams={searchParams} />
        </Suspense>
      </ModelsEditFrame>
    </AppShell>
  );
}

async function Version({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ model, number }, query] = await Promise.all([params, searchParams]);
  const n = numberOf(number);
  if (!isModelSlug(model) || n === null) notFound();
  const data = await loadVersionFor(model, n);
  if (!data) notFound();
  const { saved, version, content, parent } = data;
  const lines = parent ? versionDiff(parent.content, content) : [];
  return (
    <VersionDetail
      slug={model}
      name={saved.name}
      basePath="/models"
      number={version.number}
      label={versionLabel(version)}
      published={version.published}
      changeNote={version.changeNote}
      current={version.id === saved.current.id}
      reviews={0}
      content={content}
      justPublished={query.published === "1"}
      compare={parent ? { from: versionLabel(parent.version), lines, markdown: diffForDocs(versionTitle(content, parent.version.number, version.number), lines) } : null}
    />
  );
}
