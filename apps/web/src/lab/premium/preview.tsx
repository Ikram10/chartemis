import { DashboardPage, LAB_NOW } from "@/components/dashboard/dashboard-page";
import { DashboardWidgets } from "@/components/dashboard/dashboard";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { FILTER_CATEGORIES } from "@/lab/system-data";
import { Today } from "./today";
import "./preview.css";

export function Preview({ variant, brass }: { variant: "b" | "c"; brass: boolean }) {
  return (
    <div className="premium-root" data-premium={variant} data-accent={brass ? "brass" : undefined}>
      {variant === "b" ? <DashboardPage /> : (
        <AppShell active="dashboard" now={LAB_NOW}>
          <div className="premium-stack">
            <PageHeader title="Dashboard" filterCategories={FILTER_CATEGORIES} dateRange="Nov 2026" account="FTMO 100k · Challenge" />
            <Today now={LAB_NOW} />
            <div className="premium-figures"><DashboardWidgets /></div>
          </div>
        </AppShell>
      )}
    </div>
  );
}
