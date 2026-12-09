"use client";

import { useState, type ReactNode } from "react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { createGrading } from "@/lib/grading/engine";
import { LAB_SOURCE, useGrading } from "@/lab/grading-lab";
import { GradingProvider } from "./grading-context";

const VALUE = { src: LAB_SOURCE, useGrading, shell: { variant: "lab", now: LAB_NOW }, homeHref: "/lab/dashboard", homeLabel: "Back to the Dashboard", closeHref: "/lab/app-shell/day/close", note: "In the lab, grades are kept in this tab only." } as const;

/**
 * The grading lab's routes run on the fixture month. With `back`, one trade on its own, as a backtest
 * session's grade page opens it (`returnPath`): Save returns there, and the frame leads back to it.
 */
export function LabGradingProvider({ back, trade, children }: { back?: { readonly href: string; readonly label: string }; trade?: string; children: ReactNode }) {
  const [value] = useState(() => {
    if (!back) return VALUE;
    const src = { ...LAB_SOURCE, queue: trade ? [trade] : LAB_SOURCE.queue, queueTotal: 1, practiceQueue: undefined, returnPath: back.href };
    return { ...VALUE, src, useGrading: createGrading(src), homeHref: back.href, homeLabel: back.label };
  });
  return <GradingProvider value={value}>{children}</GradingProvider>;
}
