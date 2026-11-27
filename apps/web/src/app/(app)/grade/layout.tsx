import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LiveGradingProvider } from "@/components/grading/live-grading-provider";
import { AppShell } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { loadGradingData } from "@/lib/grading/data";

/**
 * /grade (Phase 4C-i): the grading queue and panel on your own trades. The source is read once and
 * kept while you move from trade to trade, so the queue and this session's grades stay put.
 */
export default function GradeLayout({ children }: LayoutProps<"/grade">) {
  return (
    <Suspense
      fallback={
        <AppShell active="grade" variant="app" collapsed>
          <div aria-busy className="flex flex-col gap-5">
            <span className="sr-only">Loading your trades to grade</span>
            <div aria-hidden className="h-7 w-72 rounded-md bg-raised" />
            <div aria-hidden className="card-surface h-[560px]" />
          </div>
        </AppShell>
      }
    >
      <Loaded>{children}</Loaded>
    </Suspense>
  );
}

async function Loaded({ children }: { children: React.ReactNode }) {
  const data = await loadGradingData();
  if (!data.models.length) {
    return (
      <AppShell active="grade" variant="app" collapsed>
        <EmptyState
          title="Add a model to grade against"
          description="Grading checks each trade against your model's rules."
          action={
            <Link href={"/models" as Route} className={buttonVariants()}>
              Go to Models
            </Link>
          }
        />
      </AppShell>
    );
  }
  return <LiveGradingProvider data={data}>{children}</LiveGradingProvider>;
}
