import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GradeFrame } from "@/components/grading/grade-frame";
import { GradePanel } from "@/components/grading/grade-panel";
import { LabDebrief } from "@/components/grading/lab-debrief";
import { LabGradingProvider } from "@/components/grading/lab-grading-provider";
import { tradeFor } from "@/lab/grading-lab";

/** Sample states for capture and review: rule-break, discretionary, results-hidden, outcome-scoped hidden, and draft conflicts. */
const STATES = ["rule-break", "discretionary", "hidden", "hidden-scoped", "conflict", "saved-won", "debrief"] as const;
type State = (typeof STATES)[number];

export function generateStaticParams() {
  return [
    { day: "19-nov", state: "rule-break" },
    { day: "19-nov", state: "discretionary" },
    { day: "19-nov", state: "conflict" },
    { day: "19-nov", state: "saved-won" },
    { day: "19-nov", state: "debrief" },
    { day: "19-nov", state: "hidden" },
    { day: "9-nov", state: "hidden" },
    { day: "11-nov", state: "hidden" },
    { day: "12-oct", state: "hidden" },
    { day: "19-nov", state: "hidden-scoped" },
    { day: "9-nov", state: "hidden-scoped" },
    { day: "11-nov", state: "hidden-scoped" },
    { day: "12-oct", state: "hidden-scoped" },
  ];
}

export const metadata: Metadata = { title: "Grade trades · sample state · Lab" };

export default async function LabGradeStatePage({ params }: PageProps<"/lab/grade/[day]/[state]">) {
  const { day, state } = await params;
  if (!tradeFor(day) || !STATES.includes(state as State)) notFound();
  const s = state as State;
  if (s === "debrief") {
    return (
      <LabGradingProvider>
        <LabDebrief>
          <GradeFrame current={day}>
            <GradePanel key={`${day}-debrief`} slug={day} />
          </GradeFrame>
        </LabDebrief>
      </LabGradingProvider>
    );
  }
  if (s === "hidden") {
    return (
      <LabGradingProvider initialHideResults withAttachments>
        <GradeFrame current={day}>
          <GradePanel key={`${day}-hidden`} slug={day} />
        </GradeFrame>
      </LabGradingProvider>
    );
  }
  if (s === "hidden-scoped") {
    return (
      <LabGradingProvider initialHideResults scoped persistKey="chartemis.lab.grade.scoped.v1">
        <GradeFrame current={day}>
          <GradePanel key={`${day}-hidden-scoped`} slug={day} />
        </GradeFrame>
      </LabGradingProvider>
    );
  }
  if (s === "conflict" || s === "saved-won") {
    return (
      <LabGradingProvider seedConflict={s === "conflict" ? "changed" : "saved-won"}>
        <GradeFrame current={day}>
          <GradePanel key={`${day}-${s}`} slug={day} />
        </GradeFrame>
      </LabGradingProvider>
    );
  }
  return (
    <GradeFrame current={day}>
      <GradePanel key={`${day}-${s}`} slug={day} preset={s} />
    </GradeFrame>
  );
}
