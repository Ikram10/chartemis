"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { discardTaxonomyDraft, publishTaxonomyDraft, saveTaxonomyDraft } from "@/lib/taxonomy/actions";
import { TaxonomyEditor, type TaxonomyEditorProps } from "./taxonomy-editor";

/**
 * The taxonomy editor on the real page (Phase 3C-ii): saving, publishing and discarding go through the
 * server actions. After a publish it opens the new version's page; after a discard, the Tags tab.
 */
export function AppTaxonomyEditor(props: Omit<TaxonomyEditorProps, "actions" | "basePath">) {
  const router = useRouter();
  return (
    <TaxonomyEditor
      {...props}
      basePath="/settings/tags"
      actions={{
        save: (content) => saveTaxonomyDraft(content, props.base.number),
        publish: async (content, note) => {
          const result = await publishTaxonomyDraft(content, note, props.base.number);
          if (result.ok) router.push(`/settings/tags/versions/${result.number}?published=1` as Route);
          return result;
        },
        discard: async () => {
          const result = await discardTaxonomyDraft();
          if (result.ok) router.push("/settings/tags" as Route);
          return result;
        },
      }}
    />
  );
}
