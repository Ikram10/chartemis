import type { Metadata } from "next";
import { Suspense } from "react";
import { AppModelsProvider } from "@/components/models-next/app-provider";
import { TagLibrarySkeleton } from "@/components/models-next/skeletons";
import { TagLibraryEditor } from "@/components/models-next/tag-library";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { loadLibrary } from "@/lib/models/data";

export const metadata: Metadata = { title: "Tags · Settings" };

export default function TagsPage() {
  return (
    <SettingsFrame active="tags" title="Tags" description="One tag library for every model. Edit in place; changes save as you go." variant="app" wide>
      <Suspense fallback={<TagLibrarySkeleton />}>
        <Library />
      </Suspense>
    </SettingsFrame>
  );
}

async function Library() {
  const data = await loadLibrary("/settings/tags");
  return (
    <AppModelsProvider init={{ ...data, templates: [], setups: [] }}>
      <TagLibraryEditor />
    </AppModelsProvider>
  );
}
