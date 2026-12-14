import { cookies } from "next/headers";
import { Suspense } from "react";
import { LabGradingProvider } from "@/components/grading/lab-grading-provider";
import { HIDE_RESULTS_COOKIE } from "@/lib/grading/hidden-projection";

async function LabGradeLoaded({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const initialHideResults = store.get(HIDE_RESULTS_COOKIE)?.value === "1";
  return (
    <LabGradingProvider initialHideResults={initialHideResults} persistKey="chartemis.lab.grade.v1">
      {children}
    </LabGradingProvider>
  );
}

/** Every grading lab route runs on the fixture month (the real /grade has its own provider). */
export default function LabGradeLayout({ children }: LayoutProps<"/lab/grade">) {
  return (
    <Suspense fallback={null}>
      <LabGradeLoaded>{children}</LabGradeLoaded>
    </Suspense>
  );
}
