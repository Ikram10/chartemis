import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GradeFrame } from "@/components/grading/grade-frame";
import { GradePanel } from "@/components/grading/grade-panel";
import { tradeFor } from "@/lab/grading-lab";

/** Sample states for capture and review: a hard rule missed with its reason, discretionary, the keys. */
const STATES = ["rule-break", "discretionary", "keys"] as const;
type State = (typeof STATES)[number];

export function generateStaticParams() {
  return STATES.map((state) => ({ day: "19-nov", state }));
}

export const metadata: Metadata = { title: "Grade trades · sample state · Lab" };

export default async function LabGradeStatePage({ params }: PageProps<"/lab/grade/[day]/[state]">) {
  const { day, state } = await params;
  if (!tradeFor(day) || !STATES.includes(state as State)) notFound();
  const s = state as State;
  return (
    <GradeFrame current={day}>
      <GradePanel key={`${day}-${s}`} slug={day} preset={s === "keys" ? undefined : s} keysOpen={s === "keys"} />
    </GradeFrame>
  );
}
