import "server-only";
import type { Metadata } from "next";
import { NEXT_MODEL_TAB_LABEL, type NextModelTab } from "@/components/models-next/tabs";
import { loadLibrary } from "@/lib/models/data";

/** "SLQ · Rules · Models", so each tab has its own title and the route change is announced. */
export async function modelTitle(slug: string, tab: NextModelTab): Promise<Metadata> {
  const data = await loadLibrary(`/models/${slug}`);
  const name = data.entries.find((e) => e.slug === slug)?.model.name;
  return { title: name ? `${name} · ${NEXT_MODEL_TAB_LABEL[tab]} · Models` : "Models" };
}
