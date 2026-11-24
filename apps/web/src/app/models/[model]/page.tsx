import { MODEL_SLUGS } from "@/lib/models/slugs";
import { ModelTabRoute, modelTitle } from "./model-route";

/** The three model paths are known, so each frame is prerendered; the content streams in per user. */
export function generateStaticParams() {
  return MODEL_SLUGS.map((model) => ({ model }));
}

export async function generateMetadata({ params }: PageProps<"/models/[model]">) {
  const { model } = await params;
  return modelTitle(model);
}

export default async function ModelPage({ params }: PageProps<"/models/[model]">) {
  const { model } = await params;
  return <ModelTabRoute model={model} />;
}
