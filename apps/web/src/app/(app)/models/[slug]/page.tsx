import { modelTitle } from "./model-title";

export async function generateMetadata({ params }: PageProps<"/models/[slug]">) {
  const { slug } = await params;
  return modelTitle(slug, "overview");
}

/** The Overview tab: the layout draws it. */
export default function ModelOverviewPage() {
  return null;
}
