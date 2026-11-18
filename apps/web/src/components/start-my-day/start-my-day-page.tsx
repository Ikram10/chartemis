import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import type { CalendarEvent } from "@/lab/start-my-day-data";
import { PlanTab } from "./plan-tab";
import { ReviewTab } from "./review-tab";
import { RitualHeader, type RitualTab } from "./ritual-header";

/**
 * Start My Day (design-direction §2.6): a full page with the slim icon rail and no sidebar,
 * collapsed by default here (§2.1).
 */
export function StartMyDayPage({
  tab,
  templatesOpen,
  importPending,
  events,
}: {
  tab: RitualTab;
  templatesOpen?: boolean;
  importPending?: boolean;
  events?: readonly CalendarEvent[];
}) {
  return (
    <AppShell active={null} now={LAB_NOW} collapsed>
      <div className="flex flex-col gap-6">
        <RitualHeader tab={tab} />
        {tab === "plan" ? <PlanTab templatesOpen={templatesOpen} importPending={importPending} events={events} /> : <ReviewTab />}
      </div>
    </AppShell>
  );
}
