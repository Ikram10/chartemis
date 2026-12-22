"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useEffect, useState } from "react";
import { EmptyState, PanelSkeleton } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { openTradeForGrading, type OpenTradeResult } from "@/lib/grading/open-actions";
import { GradeFrame } from "./grade-frame";
import { GradePanel } from "./grade-panel";
import { useGradingContext } from "./grading-context";
import { LiveGradingProvider } from "./live-grading-provider";

const UNREAD: OpenTradeResult = { ok: false, message: "The trade couldn't be read just now.", retry: true };

/** A trade the panel can open: one the queue brought, or any other of yours, read on its own. */
export function GradeTradeRoute({ id }: { id: string }) {
  const { src } = useGradingContext();
  if (src.trades[id]) {
    return (
      <GradeFrame current={id}>
        <GradePanel key={id} slug={id} />
      </GradeFrame>
    );
  }
  // The lab has only its own trades (no save): nothing more to read.
  return src.persist ? <OtherTrade key={id} id={id} /> : <NotHere message="It isn't one of the lab's trades." />;
}

function NotHere({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { src } = useGradingContext();
  return (
    <GradeFrame>
      <EmptyState
        title="This trade can't be graded here"
        description={message}
        action={
          <div className="flex gap-2">
            {onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
            <Link href={src.basePath as Route} className={buttonVariants({ variant: "outline" })}>
              Back to grading
            </Link>
          </div>
        }
      />
    </GradeFrame>
  );
}

/** Older than your recent grades, or on an account that isn't selected: Save returns to the trade's own page. */
function OtherTrade({ id }: { id: string }) {
  const [attempt, setAttempt] = useState(0);
  const [read, setRead] = useState<{ readonly attempt: number; readonly result: OpenTradeResult } | null>(null);
  useEffect(() => {
    let live = true;
    void openTradeForGrading(id)
      .catch(() => UNREAD)
      .then((result) => {
        if (live) setRead({ attempt, result });
      });
    return () => {
      live = false;
    };
  }, [id, attempt]);
  if (!read || read.attempt !== attempt) {
    return (
      <GradeFrame>
        <div aria-busy>
          <span className="sr-only">Loading the trade to grade</span>
          <PanelSkeleton className="h-[560px]" />
        </div>
      </GradeFrame>
    );
  }
  const { result } = read;
  if (!result.ok) return <NotHere message={result.message} onRetry={result.retry ? () => setAttempt((n) => n + 1) : undefined} />;
  return (
    <LiveGradingProvider data={result.data} back={{ href: `/trades/${id}`, label: "Back to the trade" }} live initialHideResults={result.hideResults}>
      <GradeFrame current={id}>
        <GradePanel key={id} slug={id} />
      </GradeFrame>
    </LiveGradingProvider>
  );
}
