import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import type { SessionNow } from "@/components/shell/session-indicator";

/**
 * The signed-in Models frame: the real shell and the page header, drawn at once. The body streams
 * in behind a placeholder of its own shape. Filters and the date range need trades, so they show
 * in place but disabled, as on the Dashboard.
 */
export function ModelsFrame({ account, viewMode, now, children }: { account: ReactNode; viewMode: ReactNode; now?: SessionNow; children: ReactNode }) {
  return (
    <AppShell active="strategies" variant="app" now={now}>
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumb="Tracking" title="Models" soon dateRange="This month" account={account} viewMode={viewMode} />
        {children}
      </div>
    </AppShell>
  );
}
