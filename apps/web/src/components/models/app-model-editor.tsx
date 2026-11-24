"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { discardDraft, publishDraft, saveDraft } from "@/lib/models/actions";
import { ModelEditor, type ModelEditorProps } from "./model-editor";

/**
 * The editor on the real page (Phase 3C-i): saving, publishing and discarding go through the server
 * actions. After a publish it opens the new version's page; after a discard, the model's Rules tab.
 */
export function AppModelEditor(props: Omit<ModelEditorProps, "actions" | "basePath">) {
  const router = useRouter();
  const base = `/models/${props.slug}`;
  return (
    <ModelEditor
      {...props}
      basePath="/models"
      actions={{
        save: (content) => saveDraft(props.slug, content, props.base.number),
        publish: async (content, note) => {
          const result = await publishDraft(props.slug, content, note, props.base.number);
          if (result.ok) router.push(`${base}/version/${result.number}?published=1` as Route);
          return result;
        },
        discard: async () => {
          const result = await discardDraft(props.slug);
          if (result.ok) router.push(`${base}/rules` as Route);
          return result;
        },
      }}
    />
  );
}
