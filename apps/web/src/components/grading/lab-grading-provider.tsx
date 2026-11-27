"use client";

import type { ReactNode } from "react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { LAB_SOURCE, useGrading } from "@/lab/grading-lab";
import { GradingProvider } from "./grading-context";

const VALUE = { src: LAB_SOURCE, useGrading, shell: { variant: "lab", now: LAB_NOW }, homeHref: "/lab/dashboard", homeLabel: "Back to the Dashboard", note: "In the lab, grades are kept in this tab only." } as const;

/** The grading lab's routes run on the fixture month. */
export function LabGradingProvider({ children }: { children: ReactNode }) {
  return <GradingProvider value={VALUE}>{children}</GradingProvider>;
}
