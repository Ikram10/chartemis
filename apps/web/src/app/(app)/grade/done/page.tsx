import type { Metadata } from "next";
import { AllGraded, GradeFrame } from "@/components/grading/grade-frame";

export const metadata: Metadata = { title: "All graded" };

export default function GradeDonePage() {
  return (
    <GradeFrame>
      <AllGraded />
    </GradeFrame>
  );
}
