"use client";

import { TriangleAlert } from "lucide-react";
import { activeGroups, type TradingModel } from "@chartemis/core";
import { Button } from "@/components/ui/button";
import type { GradeDraft } from "@/lib/grading/engine";
import { useGradingContext } from "./grading-context";

function draftSummary(d: GradeDraft | undefined, hidden: boolean, models: readonly TradingModel[]): string {
  if (!d) return "empty";
  // A device that already revealed the result can have answers to outcome-specific rules.
  const model = models.find((m) => m.id === d.modelId);
  const rules = hidden
    ? (model ? activeGroups(model) : []).flatMap((g) => g.rules)
        .filter((r) => r.appliesTo === "always" && r.kind !== "info" && d.results[r.id] !== undefined).length
    : Object.keys(d.results).length;
  const parts = [`${rules} ${rules === 1 ? "rule" : "rules"}`];
  if (d.tagIds.length) parts.push(`${d.tagIds.length} ${d.tagIds.length === 1 ? "tag" : "tags"}`);
  if (d.stopText.trim()) parts.push("stop set");
  if (d.executionStars != null) parts.push(`${d.executionStars}/5 stars`);
  if (d.emotion) parts.push(d.emotion.toLowerCase());
  return parts.join(" · ");
}

/**
 * A draft changed on another device since this one last synced (0038; Q137 reopened, Codex review W2):
 * nothing is overwritten until you choose. "Use the other device's" takes its draft (or ends this one
 * when it was saved or discarded there, letting a saved grade win); "Keep this one" writes this draft over it.
 */
export function DraftConflictNote({ slug, hiddenActive }: { slug: string; hiddenActive: boolean }) {
  const { src, useGrading, allowResumableDrafts = false } = useGradingContext();
  const conflict = useGrading((s) => s.conflicts[slug]);
  const mine = useGrading((s) => s.drafts[slug]);
  if (!conflict) return null;
  const store = useGrading.getState;
  // A conflict raised by another tab in this browser (#205 review) names the tab, not a device.
  const where = conflict.local ? "in another tab" : "on another device";
  const here = conflict.local ? "This tab" : "This device";
  const other = conflict.local ? "Other tab" : "Other device";
  if (!allowResumableDrafts) {
    return (
      <div role="alert" className="card-surface flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <p className="type-body inline-flex min-w-0 flex-1 items-center gap-2 text-foreground">
          <TriangleAlert aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" />
          {conflict.theirs
            ? `This trade's draft changed ${where} since you opened it here.`
            : `This trade's draft was saved or discarded ${where} since you opened it here.`}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => store().useTheirs(slug)}>
            {conflict.theirs ? (conflict.local ? "Use the other tab's" : "Use the other device's") : "Drop this draft"}
          </Button>
          <Button variant="ghost" onClick={() => store().keepMine(slug)}>
            Keep this one
          </Button>
        </div>
      </div>
    );
  }
  const hasSavedGrade = !!src.trades[slug]?.previous;
  const summary = (draft: GradeDraft | undefined) => draftSummary(draft, hiddenActive, src.models);
  return (
    <div role="alert" data-draft-conflict className="card-surface flex flex-col gap-3 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="type-body inline-flex items-start gap-2 text-foreground">
          <TriangleAlert aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-ochre" />
          <span>
            {conflict.theirs
              ? `This trade's draft changed ${where} since you opened it here.`
              : hasSavedGrade
                ? "The saved grade wins. Keeping this draft leaves the grade unchanged until you save again."
                : `This trade's draft was saved or discarded ${where} since you opened it here.`}
          </span>
        </p>
        {conflict.theirs ? (
          <p className="type-label pl-6 text-muted-foreground tabular-nums">
            {here}: {summary(mine)} · {other}: {summary(conflict.theirs)}
          </p>
        ) : (
          <p className="type-label pl-6 text-muted-foreground tabular-nums">
            {here}: {summary(mine)}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 pl-6 sm:pl-0">
        <Button variant="outline" className="max-sm:min-h-10" onClick={() => store().useTheirs(slug)}>
          {conflict.theirs ? (conflict.local ? "Use the other tab's" : "Use the other device's") : "Drop this draft"}
        </Button>
        <Button variant="ghost" className="max-sm:min-h-10" onClick={() => store().keepMine(slug)}>
          Keep this one
        </Button>
      </div>
    </div>
  );
}
