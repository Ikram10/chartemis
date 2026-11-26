import type { Metadata } from "next";
import { AllGraded, GradeFrame } from "@/components/grading/grade-frame";

export const metadata: Metadata = { title: "All graded · Lab" };

export default function LabGradeDonePage() {
  return (
    <GradeFrame>
      <AllGraded sampleIfEmpty />
    </GradeFrame>
  );
}
