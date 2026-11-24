import type { Metadata } from "next";
import { Suspense } from "react";
import { AppTaxonomyEditor } from "@/components/settings/app-taxonomy-editor";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { TagsSkeleton } from "@/components/settings/tags-skeleton";
import { loadTaxonomyEditor } from "@/lib/taxonomy/data";

export const metadata: Metadata = { title: "Edit tags · Settings" };

/** The taxonomy draft editor (Phase 3C-ii): the frame at once, the draft streamed in. A visit writes nothing. */
export default function TagsEditPage() {
  return (
    <SettingsFrame active="tags" title="Tags" description="A draft of your tag categories and tags. Publishing makes it the version every trade uses." variant="app" wide>
      <Suspense fallback={<TagsSkeleton />}>
        <Editor />
      </Suspense>
    </SettingsFrame>
  );
}

async function Editor() {
  const data = await loadTaxonomyEditor();
  return (
    <AppTaxonomyEditor
      base={{ number: data.current.number, label: data.current.label, content: data.content }}
      draft={data.draftContent}
      inUse={data.inUse}
      draftStarted={data.draft?.started ?? null}
    />
  );
}
