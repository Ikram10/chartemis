import { LabGradingProvider } from "@/components/grading/lab-grading-provider";

/** Every grading lab route runs on the fixture month (the real /grade has its own provider). */
export default function LabGradeLayout({ children }: LayoutProps<"/lab/grade">) {
  return (
    <LabGradingProvider syncPreference persistKey="chartemis.lab.grade.v1">
      {children}
    </LabGradingProvider>
  );
}
