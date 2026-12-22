import type { Route } from "next";
import Link from "@/components/ui/link";
import { Suspense } from "react";
import { QueueGate } from "@/components/grading/queue-gate";
import { LiveGradingProvider } from "@/components/grading/live-grading-provider";
import { AppShell } from "@/components/shell/app-shell";
import { EmptyState, PanelSkeleton } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { loadGradingData } from "@/lib/grading/data";
import { initialHideResults } from "@/lib/grading/preference";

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
            <div aria-hidden className="h-7 w-72 max-w-full rounded-md bg-(--ct-skeleton)" />
            <PanelSkeleton className="h-[560px]" />
          </div>
        </AppShell>
      }
    >
      <Loaded>{children}</Loaded>
    </Suspense>
  );
}

/** A screen with no grading yet: a heading and one next step. */
function Gate({ title, description, href, action, secondary }: { title: string; description: string; href: string; action: string; secondary?: { href: string; label: string } }) {
  return (
    <AppShell active="grade" variant="app" collapsed>
      <h1 className="sr-only">Grade</h1>
      <EmptyState
        title={title}
        description={description}
        action={
          <div className="flex gap-2">
            <Link href={href as Route} className={buttonVariants()}>
              {action}
            </Link>
            {secondary ? (
              <Link href={secondary.href as Route} className={buttonVariants({ variant: "outline" })}>
                {secondary.label}
              </Link>
            ) : null}
          </div>
        }
      />
    </AppShell>
  );
}

async function Loaded({ children }: { children: React.ReactNode }) {
  const data = await loadGradingData();
  if (!data.hasSettings) {
    return <Gate title="Set your time zone and risk first" description="Grading reads your trades in your time zone and checks their risk against your cap." href="/settings/sessions" action="Go to Settings" />;
  }
  if (!data.models.length) {
    return <Gate title="Add a model to grade against" description="Grading checks each trade against your model's rules." href="/models" action="Go to Models" />;
  }
  const provider = async (inner: React.ReactNode) => <LiveGradingProvider data={data} initialHideResults={await initialHideResults()}>{inner}</LiveGradingProvider>;
  if (!data.queue.length && !data.graded.length) {
    const gate = (
      <Gate
        title="No trades to grade yet"
        description={data.needPipValue ? `${data.needPipValue} ${data.needPipValue === 1 ? "trade waits" : "trades wait"} for a pip value in its account's currency (Settings → Instruments).` : "Import a file or add a trade, then grade it here."}
        href="/import"
        action="Import trades"
        secondary={{ href: "/add-trade", label: "Add trade" }}
      />
    );
    return provider(<QueueGate gate={gate}>{children}</QueueGate>);
  }
  return provider(children);
}
