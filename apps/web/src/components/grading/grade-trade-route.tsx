"use client";

import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { GradeFrame } from "./grade-frame";
import { GradePanel } from "./grade-panel";
import { useGradingContext } from "./grading-context";

/** A trade the panel can open (queued, or graded recently), or a plain way back. */
export function GradeTradeRoute({ id }: { id: string }) {
  const { src } = useGradingContext();
  if (!src.trades[id]) {
    return (
      <GradeFrame>
        <EmptyState
          title="This trade can't be graded here"
          description="It may be archived, missed, older than your recent trades, or on an account that isn't selected."
          action={
            <Link href={src.basePath as Route} className={buttonVariants({ variant: "outline" })}>
              Back to grading
            </Link>
          }
        />
      </GradeFrame>
    );
  }
  return (
    <GradeFrame current={id}>
      <GradePanel key={id} slug={id} />
    </GradeFrame>
  );
}
