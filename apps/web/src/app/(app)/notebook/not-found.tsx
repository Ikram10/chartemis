import type { Route } from "next";
import Link from "@/components/ui/link";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";

/** A note, folder or day that isn't there (or isn't yours). */
export default function NotebookNotFound() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <EmptyState
        title="That note isn't here"
        description="It may have been deleted, or the link is wrong."
        action={
          <Link href={"/notebook" as Route} className={buttonVariants({ variant: "outline" })}>
            Back to the Notebook
          </Link>
        }
      />
    </main>
  );
}
