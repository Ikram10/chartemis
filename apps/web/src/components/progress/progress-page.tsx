import { ChartLine } from "lucide-react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { PrivacyToggle } from "@/components/view-mode-switch";
import { labProgressStatesView, labProgressView, PROGRESS_RULES } from "@/lab/progress-data";
import { FTMO_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";
import { FILTER_CATEGORIES } from "@/lab/system-data";
import { ProgressRulesEditor } from "./progress-rules-editor";
import { ProgressTracker } from "./progress-tracker";

/** Progress Tracker lab screens (design-direction §2.10). */
export function ProgressPage({ edit = false, states = false }: { edit?: boolean; /** Sample days that show every mark. */ states?: boolean }) {
  return (
    <AppShell
      active="progress"
      now={LAB_NOW}
      headerAccount={<AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id]} placement="header" />}
    >
      <div className="flex flex-col gap-6">
        <PageHeader title="Progress Tracker" icon={<ChartLine />} context={progressContext()} filterCategories={FILTER_CATEGORIES} dateRange="Nov 2026" account="FTMO 100k · Challenge" viewMode={<PrivacyToggle />} />
        {edit ? <ProgressRulesEditor rules={PROGRESS_RULES} backHref="/lab/progress" /> : <ProgressTracker view={states ? labProgressStatesView() : labProgressView()} />}
      </div>
    </AppShell>
  );
}

/** The title's context line (page titles, Ikram 9 Dec 2026): what the scores cover, not the streak (the page's hero). */
function progressContext(): string {
  const v = labProgressView();
  return `${v.periodLabel} · ${v.summaries.length} rules in force`;
}
