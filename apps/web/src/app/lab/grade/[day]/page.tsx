import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GradeFrame } from "@/components/grading/grade-frame";
import { GradePanel } from "@/components/grading/grade-panel";
import { PRACTICE_QUEUE, tradeFor } from "@/lab/grading-lab";

export function generateStaticParams() {
  return PRACTICE_QUEUE.map((day) => ({ day }));
}

export async function generateMetadata({ params }: PageProps<"/lab/grade/[day]">): Promise<Metadata> {
  const { day } = await params;
  return { title: `Grade ${tradeFor(day)?.dateLabel ?? "trade"} · Lab` };
}

export default async function LabGradeTradePage({ params }: PageProps<"/lab/grade/[day]">) {
  const { day } = await params;
  if (!PRACTICE_QUEUE.includes(day)) notFound();
  return (
    <GradeFrame current={day}>
      <GradePanel key={day} slug={day} />
    </GradeFrame>
  );
}
