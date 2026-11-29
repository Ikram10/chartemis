"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AppAttachmentGallery } from "@/components/attachments/app-gallery";
import { saveReview } from "@/lib/grading/actions";
import type { LiveGradingData } from "@/lib/grading/data";
import { createGrading, type GradingSource } from "@/lib/grading/engine";
import { GradingProvider } from "./grading-context";

/**
 * The real /grade on your own trades: the source from the server, the save through `saveReview`,
 * and drafts kept in this browser until saved (Q137). A pasted screenshot is saved with the trade at once (4E-ii).
 */
export function LiveGradingProvider({ data, children }: { data: LiveGradingData; children: ReactNode }) {
  const [value] = useState(() => {
    const src: GradingSource = {
      ...data,
      queue: data.queue,
      basePath: "/grade",
      screenshots: false,
      // Saved with the trade at once (4E plan decision 6), so a draft kept in the browser never holds an image.
      attachments: (tradeId) => <AppAttachmentGallery key={tradeId} owner={{ kind: "trade", id: tradeId }} label="Screenshots" paste className="card-surface p-4" />,
      persist: (slug, input) =>
        saveReview(slug, input.rev, {
          modelId: input.draft.modelId,
          discretionary: input.draft.discretionary,
          results: input.draft.results,
          reasons: input.draft.reasons,
          tagIds: input.draft.tagIds,
          emotion: input.draft.emotion,
          stopText: input.draft.stopText,
          seconds: input.seconds,
        }),
    };
    return { src, useGrading: createGrading(src, { persistKey: data.draftKey }), shell: { variant: "app" as const }, homeHref: "/trades", homeLabel: "Back to Trades" };
  });
  // Drafts kept in this browser come back once the page has hydrated (Q137).
  useEffect(() => {
    void value.useGrading.persist?.rehydrate();
  }, [value]);
  return <GradingProvider value={value}>{children}</GradingProvider>;
}
