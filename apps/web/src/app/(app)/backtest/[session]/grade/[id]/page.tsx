import type { Metadata, Route } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { GradeFrame } from "@/components/grading/grade-frame";
import { GradePanel } from "@/components/grading/grade-panel";
import { LiveGradingProvider } from "@/components/grading/live-grading-provider";
import { AppShell } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { isUuid } from "@/lib/backtest/input";
import { loadGradingData } from "@/lib/grading/data";
import { initialHideResults } from "@/lib/grading/preference";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Grade · Backtesting" };

/**
 * Grading one of a session's trades (Phase 6B-ii): the panel on that trade alone, read on any of your
 * accounts (so a backtest account needn't be selected in the header), and Save returns to the session.
 * The model is the session's (guardrail 6) and the risk is checked on the balance it was sized on (Q183).
 */
export default async function SessionGradePage({ params }: PageProps<"/backtest/[session]/grade/[id]">) {
  const { session, id } = await params;
  if (!isUuid(session) || !isUuid(id)) notFound();
  // The trade must be one of this session's, so "Back to the session" leads where it came from.
  const [data, owner] = await Promise.all([loadGradingData(id), createClient().then((s) => s.from("trades").select("backtest_session_id").eq("id", id).maybeSingle())]);
  if (owner.error) throw new Error("Could not read the trade to grade");
  if (!owner.data || owner.data.backtest_session_id !== session) notFound();
  const back = { href: `/backtest/${session}`, label: "Back to the session" };
  if (!data.trades[id]) {
    return (
      <AppShell active="backtest" variant="app" collapsed>
        <h1 className="sr-only">Grade</h1>
        <EmptyState
          title="This trade can't be graded here"
          description={data.needPipValue ? "It waits for a pip value in its account's currency (Settings → Instruments)." : "It may be archived or no longer in this session."}
          action={
            <Link href={back.href as Route} className={buttonVariants({ variant: "outline" })}>
              {back.label}
            </Link>
          }
        />
      </AppShell>
    );
  }
  return (
    <LiveGradingProvider data={{ ...data, queue: [id], queueTotal: 1 }} back={back} initialHideResults={await initialHideResults()}>
      <GradeFrame current={id}>
        <GradePanel key={id} slug={id} />
      </GradeFrame>
    </LiveGradingProvider>
  );
}
