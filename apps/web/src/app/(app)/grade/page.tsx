import type { Metadata } from "next";
import { GradeHome } from "@/components/grading/grade-frame";

export const metadata: Metadata = { title: "Grade" };

/** The next trade still to grade, or "All graded". */
export default function GradePage() {
  return <GradeHome />;
}
