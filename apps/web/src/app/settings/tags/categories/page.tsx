import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { TagsSkeleton } from "@/components/settings/tags-skeleton";
import { AppTagsTab } from "../tags-tab";

export const metadata: Metadata = { title: "Tag categories · Settings" };

export default function TagCategoriesPage() {
  return (
    <SettingsFrame active="tags" title="Tags" description="Your tag categories and tags, with each playbook description. Every model and discretion trade uses them." variant="app" wide>
      <Suspense fallback={<TagsSkeleton />}>
        <AppTagsTab tab="categories" />
      </Suspense>
    </SettingsFrame>
  );
}
