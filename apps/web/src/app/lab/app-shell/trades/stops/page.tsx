import { ShieldQuestion } from "lucide-react";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { LAB_MISSING_STOPS, LAB_MOVED_STOPS } from "@/lab/moved-stops-data";
import { LabCheckStops } from "./lab-check-stops";

/** Lab twin of /trades/stops (premium plan D4): the sample's stops that look moved. */
export default function LabCheckStopsPage() {
  return (
    <AppShell active="trades" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Check stops" icon={<ShieldQuestion />} soon dateRange="" account={null} />
        <LabCheckStops rows={LAB_MOVED_STOPS} missing={LAB_MISSING_STOPS} />
      </div>
    </AppShell>
  );
}
