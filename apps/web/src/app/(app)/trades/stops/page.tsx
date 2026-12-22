import { PanelSkeleton } from "@/components/states";
import { ShieldQuestion } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountControl } from "@/components/accounts/header-controls";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { CheckStops } from "@/components/trades/check-stops";
import { confirmStop, correctStop } from "@/lib/trades/stop-actions";
import { loadMovedStops } from "@/lib/trades/moved-stops";

export const metadata: Metadata = { title: "Check stops" };

/** Stops that look moved (premium plan D4): a review list, never an automatic change. */
export default function CheckStopsPage() {
  return (
    <AppShell active="trades" variant="app" headerAccount={<AccountControl pathname="/trades/stops" />}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Check stops" icon={<ShieldQuestion />} soon dateRange="" account={null} />
        <Suspense fallback={<PanelSkeleton className="h-64" />}>
          <List />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function List() {
  const { rows, unconfirmed, unconfirmedChecked, missing, missingUnread } = await loadMovedStops();
  return <CheckStops rows={rows} unconfirmed={unconfirmed} unconfirmedChecked={unconfirmedChecked} missing={missing} missingUnread={missingUnread} actions={{ confirm: confirmStop, correct: correctStop }} />;
}
