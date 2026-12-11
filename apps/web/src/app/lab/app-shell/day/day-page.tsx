import { labRuleToWatch } from "@/lab/review-data";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { TodayCard } from "@/components/dashboard/today-card";
import { JournalFrame } from "@/components/today/journal-frame";
import type { TodayTab } from "@/components/today/live-today";
import { LAB_TODAY_LINKS, SETUP_STATES } from "@/lab/app-shell-data";
import { labProgressView } from "@/lab/progress-data";
import { MEMO_TEMPLATE_BODY } from "@/lab/start-my-day-data";
import { EventCalendar, uncoveredReleases } from "@/components/calendar/event-calendar";
import { LAB_WEEK, LAB_WEEK_NOTE } from "@/lab/calendar-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";
import { LabDay } from "./lab-day";

/** The real Today (4D-i) on the fixture day, both moments of the page. */
export function LabDayPage({ tab, variant }: { tab: TodayTab; variant?: "graded" }) {
  const state = SETUP_STATES.setUp;
  return (
    <JournalFrame active="today" title="Today" collapsed privacyOnly={tab === "close"}>
      <LabDay
        tab={tab}
        variant={variant}
        journal={labProgressView().today.checks.find((c) => c.rule === "journal-by") ?? null}
        template={{ name: "Pre-Market Bias Memo", body: MEMO_TEMPLATE_BODY }}
        todayCard={
          <>
            <TodayCard settings={state.settings} accounts={state.accounts} now={LAB_NOW} links={LAB_TODAY_LINKS} watch={labRuleToWatch()} tradesToday={1} />
            {tab === "prepare" ? <EventCalendar week={LAB_WEEK} sessions={LAB_SETTINGS.sessions} zoneLabel="UK times" sampleNote={LAB_WEEK_NOTE} uncovered={uncoveredReleases(LAB_SETTINGS.news.releases.map((r) => r.key))} /> : null}
          </>
        }
      />
    </JournalFrame>
  );
}
