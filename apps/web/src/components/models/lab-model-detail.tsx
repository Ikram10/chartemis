"use client";

import { labModelView } from "@/lab/models-data";
import type { ModelSlug } from "@/lib/models/slugs";
import { ModelDetail, type ModelTab } from "./model-detail";

/** The lab's model detail: the approved screens, built from the fixtures in the browser. */
export function LabModelDetail({ slug, tab }: { slug: ModelSlug; tab: ModelTab }) {
  return <ModelDetail view={labModelView(slug)} tab={tab} />;
}
