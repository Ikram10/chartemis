"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { discardTaxonomyDraft, publishTaxonomyDraft, saveTaxonomyDraft } from "@/lib/taxonomy/actions";
import { TaxonomyEditor, type TaxonomyEditorProps } from "./taxonomy-editor";

/**
 * The taxonomy editor on the real page (Phase 3C-ii): saving, publishing and discarding go through the
 * server actions. After a publish it opens the new version's page; after a discard, the Tags tab.
 */
/** A call that never reached the server (offline, a deploy in between) reads as a message, so the editor never stays busy. */
async function reached<T>(call: Promise<T>): Promise<T | { ok: false; message: string }> {
  try {
    return await call;
  } catch {
    return { ok: false, message: "That didn't reach the server. Check your connection and try again." };
  }
}

export function AppTaxonomyEditor(props: Omit<TaxonomyEditorProps, "actions" | "basePath">) {
  const router = useRouter();
  return (
    <TaxonomyEditor
      {...props}
      basePath="/settings/tags"
      actions={{
        save: (content) => reached(saveTaxonomyDraft(content, props.base.number)),
        publish: async (content, note) => {
          const result = await reached(publishTaxonomyDraft(content, note, props.base.number));
          if (result.ok) router.push(`/settings/tags/versions/${result.number}?published=1` as Route);
          return result;
        },
        discard: async () => {
          const result = await reached(discardTaxonomyDraft(props.base.number));
          if (result.ok) router.push("/settings/tags" as Route);
          return result;
        },
      }}
    />
  );
}
