import { versionLabel } from "@chartemis/core";
import { notFound } from "next/navigation";
import { VersionDetail } from "@/components/models/version-detail";
import { APP_MODELS_LAB_PATH, LAB_SEEDED, LabModelsFrame } from "@/lab/app-models";
import { MODEL_SLUGS } from "@/lib/models/slugs";

export function generateStaticParams() {
  return MODEL_SLUGS.map((model) => ({ model, number: "1" }));
}

/** The seeded version 1 of a model, read only, as the real version page shows it (the Versions tab links here). */
export default async function LabAppModelVersionPage({ params }: PageProps<"/lab/app-shell/models/[model]/version/[number]">) {
  const { model, number } = await params;
  const saved = LAB_SEEDED.models.find((m) => m.slug === model);
  const version = saved?.versions.find((v) => String(v.number) === number);
  if (!saved || !version) notFound();
  return (
    <LabModelsFrame>
      <VersionDetail
        slug={saved.slug}
        name={saved.name}
        basePath={APP_MODELS_LAB_PATH}
        number={version.number}
        label={versionLabel(version)}
        published={version.published}
        changeNote={version.changeNote}
        current={version.id === saved.current.id}
        reviews={0}
        content={saved.content}
        compare={null}
      />
    </LabModelsFrame>
  );
}
