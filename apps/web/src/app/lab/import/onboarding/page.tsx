import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { MultiMarketOnboarding } from "@/components/entry/multi-market-onboarding";
import { AppShell } from "@/components/shell/app-shell";
import { ViewModeSwitch } from "@/components/view-mode-switch";

export const metadata = { title: "Multi-market onboarding & contract check · Import" };

export default function LabImportOnboardingPage() {
  return (
    <AppShell active={null} now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="type-page-title">Multi-market onboarding &amp; contract check</h1>
          </div>
          <ViewModeSwitch />
        </div>
        <MultiMarketOnboarding />
      </div>
    </AppShell>
  );
}
