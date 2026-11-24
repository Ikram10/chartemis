import { MODEL_SLUGS } from "@/lib/models/slugs";
import { LabAppModel } from "./lab-model";

export function generateStaticParams() {
  return MODEL_SLUGS.map((model) => ({ model }));
}

export default async function LabAppModelPage({ params }: PageProps<"/lab/app-shell/models/[model]">) {
  const { model } = await params;
  return <LabAppModel model={model} />;
}
