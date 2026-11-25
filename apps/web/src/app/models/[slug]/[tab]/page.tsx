import { notFound } from "next/navigation";
import { isNextModelTab } from "@/components/models-next/tabs";
import { modelTitle } from "../model-title";

export async function generateMetadata({ params }: PageProps<"/models/[slug]/[tab]">) {
  const { slug, tab } = await params;
  return isNextModelTab(tab) && tab !== "overview" ? modelTitle(slug, tab) : { title: "Models" };
}

/** One tab: the layout draws it; an unknown tab is not found. */
export default async function ModelTabPage({ params }: PageProps<"/models/[slug]/[tab]">) {
  const { tab } = await params;
  if (!isNextModelTab(tab) || tab === "overview") notFound();
  return null;
}
