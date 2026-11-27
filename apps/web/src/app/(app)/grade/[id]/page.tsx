import type { Metadata } from "next";
import { GradeTradeRoute } from "@/components/grading/grade-trade-route";

export const metadata: Metadata = { title: "Grade a trade" };

/** One trade in the grading panel: from the queue, or a graded one to grade again (Q136). */
export default async function GradeTradePage({ params }: PageProps<"/grade/[id]">) {
  const { id } = await params;
  return <GradeTradeRoute id={id} />;
}
