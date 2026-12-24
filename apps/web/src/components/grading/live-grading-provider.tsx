"use client";

import { useState, type ReactNode } from "react";
import { AppAttachmentGallery } from "@/components/attachments/app-gallery";
import { saveReview } from "@/lib/grading/actions";
import type { LiveGradingData } from "@/lib/grading/data";
import { createGrading, type GradingSource } from "@/lib/grading/engine";
import { GradingProvider } from "./grading-context";
import { useDraftSync } from "./use-draft-sync";

/**
 * The real /grade on your own trades: the source from the server, the save through `saveReview`,
 * and drafts kept in this browser and on the server until saved (Q137, 0038). A pasted screenshot is saved with the trade at once (4E-ii).
 */
/**
 * `back`: where Save returns when the trade isn't in the queue, with its own way home: a backtest session's
 * workbench (Phase 6B-ii), or, with `live`, the page of an older live trade, which keeps its server drafts.
 */
export function LiveGradingProvider({
  data, back, live = !back, initialHideResults, children,
}: {
  data: LiveGradingData;
  back?: { readonly href: string; readonly label: string };
  live?: boolean;
  initialHideResults: boolean;
  children: ReactNode;
}) {
  const [value] = useState(() => {
    const src: GradingSource = {
      ...data,
      queue: data.queue,
      basePath: "/grade",
      returnPath: back?.href,
      screenshots: false,
      // Saved with the trade at once (4E plan decision 6), so a draft kept in the browser never holds an image.
      attachments: (tradeId, opts) => (
        <AppAttachmentGallery key={tradeId} owner={{ kind: "trade", id: tradeId }} label="Screenshots" heading="h2" paste veiled={opts?.veiled} className="card-surface p-4" />
      ),
      persist: (slug, input) =>
        saveReview(slug, input.rev, {
          modelId: input.draft.modelId,
          discretionary: input.draft.discretionary,
          results: input.draft.results,
          reasons: input.draft.reasons,
          tagIds: input.draft.tagIds,
          emotion: input.draft.emotion,
          executionStars: input.draft.executionStars ?? null,
          stopText: input.draft.stopText,
          seconds: input.seconds,
        }),
    };
    return {
      src,
      useGrading: createGrading(src, { persistKey: data.draftKey, initialHideResults }),
      shell: { variant: "app" as const },
      homeHref: back?.href ?? "/trades",
      homeLabel: back?.label ?? "Back to Trades",
      allowHideResults: true,
      live,
      ...(live ? { allowResumableDrafts: true, closeHref: "/today/close" } : {}),
    };
  });
  // Drafts kept in this browser come back once the page has hydrated, then sync with the server's (Q137, 0038).
  // Server sync and pruning cover live trades only: a backtest session's grading (`back` without `live`) keeps its
  // drafts in this browser and never touches other pages' copies (#205 review).
  useDraftSync(value.useGrading, live ? data.serverDrafts : null, live ? { key: data.draftKey, trades: value.src.trades } : undefined, live);
  return <GradingProvider value={value}>{children}</GradingProvider>;
}
