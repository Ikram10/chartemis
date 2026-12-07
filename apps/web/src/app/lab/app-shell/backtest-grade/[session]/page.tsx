import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GradeFrame } from "@/components/grading/grade-frame";
import { GradePanel } from "@/components/grading/grade-panel";
import { LabGradingProvider } from "@/components/grading/lab-grading-provider";
import { sessionView } from "@/lib/backtest/view";
import { LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";

export function generateStaticParams() {
  return LAB_BACKTEST_SESSIONS.sessions.map((s) => ({ session: s.id }));
}

export const metadata: Metadata = { title: "Grade · Backtesting · Lab" };

/** The twin of `/backtest/[session]/grade/[id]`: one session trade on its own (the lab's 19 Nov stands in), Save returns to the session. */
export default async function LabSessionGradePage({ params }: PageProps<"/lab/app-shell/backtest-grade/[session]">) {
  const { session } = await params;
  if (!sessionView(LAB_BACKTEST_SESSIONS, session, LAB_BT_BASE)) notFound();
  return (
    <LabGradingProvider back={{ href: `${LAB_BT_BASE}/${session}`, label: "Back to the session" }} trade="19-nov">
      <GradeFrame current="19-nov">
        <GradePanel key="19-nov" slug="19-nov" />
      </GradeFrame>
    </LabGradingProvider>
  );
}
