import { Suspense } from "react";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { ModelHeader, ModelTabsNav } from "@/components/models/model-detail";
import { ModelsFrame } from "@/components/models/models-frame";
import { ModelHeaderSkeleton, ModelTabsSkeleton } from "@/components/models/skeletons";
import { loadModelsFor } from "@/lib/models/data";
import { appModelView } from "@/lib/models/mapping";
import { isModelSlug } from "@/lib/models/slugs";

/**
 * A model's frame, header and tab bar, drawn once for all its tabs. Switching tabs streams only the
 * tab's content, so the header doesn't flash and the clicked tab keeps focus.
 */
export default function ModelLayout({ children, params }: LayoutProps<"/models/[model]">) {
  return (
    <ModelsFrame account={<AccountControl pathname="/models" />} viewMode={<UnitControl pathname="/models" />}>
      <Suspense fallback={<ModelHeaderSkeleton />}>
        <Header params={params} />
      </Suspense>
      <Suspense fallback={<ModelTabsSkeleton />}>
        <Tabs params={params} />
      </Suspense>
      {children}
    </ModelsFrame>
  );
}

async function Header({ params }: { params: LayoutProps<"/models/[model]">["params"] }) {
  const { model } = await params;
  if (!isModelSlug(model)) return null;
  const data = await loadModelsFor(`/models/${model}`);
  const saved = data.models.find((m) => m.slug === model);
  return saved ? <ModelHeader view={appModelView(saved, data.taxonomy, "/models", data.taxonomyVersion)} /> : null;
}

async function Tabs({ params }: { params: LayoutProps<"/models/[model]">["params"] }) {
  const { model } = await params;
  return isModelSlug(model) ? <ModelTabsNav basePath="/models" slug={model} /> : null;
}
