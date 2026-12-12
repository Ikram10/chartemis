"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGradingContext } from "./grading-context";

/**
 * A draft changed on another device since this one last synced (0038; Q137 reopened, Codex review W2):
 * nothing is overwritten until you choose. "Use the other device's" takes its draft (or ends this one
 * when it was saved or discarded there); "Keep this one" writes this draft over it.
 */
export function DraftConflictNote({ slug }: { slug: string }) {
  const { useGrading } = useGradingContext();
  const conflict = useGrading((s) => s.conflicts[slug]);
  if (!conflict) return null;
  const store = useGrading.getState;
  return (
    <div role="alert" className="card-surface flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <p className="type-body inline-flex min-w-0 flex-1 items-center gap-2 text-foreground">
        <TriangleAlert aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" />
        {conflict.theirs
          ? "This trade's draft changed on another device since you opened it here."
          : "This trade's draft was saved or discarded on another device since you opened it here."}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => store().useTheirs(slug)}>
          {conflict.theirs ? "Use the other device's" : "Drop this draft"}
        </Button>
        <Button variant="ghost" onClick={() => store().keepMine(slug)}>
          Keep this one
        </Button>
      </div>
    </div>
  );
}
