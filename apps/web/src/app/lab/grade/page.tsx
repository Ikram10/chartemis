import type { Metadata } from "next";
import { GradeHome } from "@/components/grading/grade-frame";

export const metadata: Metadata = { title: "Grade trades · Lab" };

/** The grading queue: the next trade still to grade opens in the panel (3R-iii, lab only). */
export default function LabGradePage() {
  return <GradeHome />;
}
