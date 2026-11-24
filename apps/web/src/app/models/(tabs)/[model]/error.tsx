"use client";

import Link from "next/link";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";

/** A tab that failed to load, inside the model's frame, so the sidebar and the tabs stay. Its detail stays on the server. */
export default function ModelError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <div className="card-surface">
      <EmptyState
        title="This tab didn't load"
        description="Something went wrong loading your model. Try again, or go back to your models."
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => unstable_retry()}>Try again</Button>
            <Link href="/models" className={buttonVariants({ variant: "outline" })}>
              Back to Models
            </Link>
          </div>
        }
      />
    </div>
  );
}
