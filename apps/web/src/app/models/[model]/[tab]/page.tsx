import { MODEL_SLUGS, MODEL_TAB_SEGMENTS } from "@/lib/models/slugs";
import { ModelTabRoute, modelTitle } from "../model-route";

export function generateStaticParams() {
  return MODEL_SLUGS.flatMap((model) => MODEL_TAB_SEGMENTS.map((tab) => ({ model, tab })));
}

export async function generateMetadata({ params }: PageProps<"/models/[model]/[tab]">) {
  const { model, tab } = await params;
  return modelTitle(model, tab);
}

export default async function ModelTabPage({ params }: PageProps<"/models/[model]/[tab]">) {
  const { model, tab } = await params;
  return <ModelTabRoute model={model} tab={tab} />;
}
