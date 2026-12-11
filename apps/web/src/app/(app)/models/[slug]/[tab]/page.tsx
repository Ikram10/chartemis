import { notFound } from "next/navigation";
import { isLiveModelTab } from "@/components/models-next/tabs";
import { modelTitle } from "../model-title";

export async function generateMetadata({ params }: PageProps<"/models/[slug]/[tab]">) {
  const { slug, tab } = await params;
  return isLiveModelTab(tab) && tab !== "overview" ? modelTitle(slug, tab) : { title: "Models" };
}

/** One tab: the layout draws it; an unknown tab is not found. */
export default async function ModelTabPage({ params }: PageProps<"/models/[slug]/[tab]">) {
  const { tab } = await params;
  if (!isLiveModelTab(tab) || tab === "overview") notFound();
  return null;
}
