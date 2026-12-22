import type { Route } from "next";
import Link from "@/components/ui/link";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";

/** A session that isn't yours or doesn't exist (an archived one can't be edited): the way back. */
export default function SessionNotFound() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <EmptyState
        title="Session not found"
        description="It may not exist, or it is archived and can't be edited until it is restored."
        action={
          <Link href={"/backtest" as Route} className={buttonVariants({ variant: "outline" })}>
            All sessions
          </Link>
        }
      />
    </main>
  );
}
