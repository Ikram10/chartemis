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
import { TodayBanner } from "@/components/today/today-banner";
import { stopSignals, tightestBuffer, todayView } from "@/lib/today/today";
import { challengeView } from "@/lib/accounts/challenge";
import { LAB_INSTANT } from "@/lab/challenge-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LabDay, type LabDayVariant } from "./lab-day";

const LIMIT_HIT_ACCOUNT = {
  id: FTMO_ACCOUNT.id,
  name: FTMO_ACCOUNT.name,
  currency: FTMO_ACCOUNT.currency,
  active: true,
  view: challengeView({
    account: FTMO_ACCOUNT,
    balance: 97_800,
    equity: 97_800,
    dayStartBalance: FTMO_ACCOUNT.baseBalance,
    ownDay: { startBalance: FTMO_ACCOUNT.baseBalance, lowBalance: 97_800 },
    highestBalance: FTMO_ACCOUNT.baseBalance,
    tradingDays: 1,
    now: LAB_INSTANT,
    maxRiskPct: LAB_SETTINGS.risk.maxRiskPct,
  }),
};

/** The real Today (4D-i) on the fixture day, both moments of the page. */
export function LabDayPage({ tab, variant }: { tab: TodayTab; variant?: LabDayVariant }) {
  const state = SETUP_STATES.setUp;
  const limitView = variant === "limits" ? todayView({ now: LAB_NOW, settings: LAB_SETTINGS, accounts: [LIMIT_HIT_ACCOUNT], tradesToday: 2 }) : null;
  const limitRoom = limitView ? tightestBuffer(limitView) : null;
  return (
    <JournalFrame active="today" title="Today" collapsed privacyOnly={tab === "close"}>
      {limitView ? (
        <div className="mb-6">
          <TodayBanner
            prepared
            graded={false}
            closed={false}
            ungraded={1}
            href="/lab/app-shell/day"
            gradeHref="/lab/grade"
            stop={stopSignals(limitView)}
            room={limitRoom ? { buffer: limitRoom, account: limitRoom.name } : null}
          />
        </div>
      ) : null}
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
