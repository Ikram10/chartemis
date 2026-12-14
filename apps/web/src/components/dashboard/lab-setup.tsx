"use client";

import { GettingStarted } from "@/components/dashboard/getting-started";
import type { SetupStep } from "@/lib/onboarding/steps";

/** Getting started in the lab: Dismiss hides it in this tab only; nothing is saved. */
export function LabGettingStarted({ steps }: { steps: readonly SetupStep[] }) {
  return <GettingStarted steps={steps} setupHref="/lab/models" onDismiss={() => undefined} showMarketDetails />;
}
