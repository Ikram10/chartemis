import { MODEL_SLUGS, MODEL_TAB_SEGMENTS } from "@/lib/models/slugs";
import { LabAppModel } from "../lab-model";

export function generateStaticParams() {
  return MODEL_SLUGS.flatMap((model) => MODEL_TAB_SEGMENTS.map((tab) => ({ model, tab })));
}

export default async function LabAppModelTabPage({ params }: PageProps<"/lab/app-shell/models/[model]/[tab]">) {
  const { model, tab } = await params;
  return <LabAppModel model={model} tab={tab} />;
}
