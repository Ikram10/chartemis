import type { ReactNode } from "react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";

/**
 * The Models frame for editing and a version's page: the page title without the filters, date range
 * and account, which don't apply to a model's rules (Phase 3C).
 */
export function ModelsEditFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="type-label text-muted-foreground">Tracking</p>
        <h1 className="type-page-title">Models</h1>
      </div>
      {children}
    </div>
  );
}

/** The lab's shell around it. */
export function LabModelsEditPage({ children }: { children: ReactNode }) {
  return (
    <AppShell active="strategies" now={LAB_NOW}>
      <ModelsEditFrame>{children}</ModelsEditFrame>
    </AppShell>
  );
}
