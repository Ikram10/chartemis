import { PanelSkeleton } from "@/components/states";
import { CalendarClock } from "lucide-react";
import { StreamedContext } from "@/components/shell/page-title";
import { TodayContext } from "@/components/shell/title-contexts";
import { wallTime } from "@chartemis/core";
import { Suspense } from "react";
import { clearOpenPnl, saveOpenPnl } from "@/lib/accounts/open-actions";
import { AppAttachmentGallery } from "@/components/attachments/app-gallery";
import { uncoveredReleases } from "@/components/calendar/event-calendar";
import { TodayCalendar } from "@/components/calendar/event-calendar-premium";
import { Unread } from "@/components/unread";
import { TodayCard } from "@/components/dashboard/today-card";
import { JournalFrame, NeedsZone } from "@/components/today/journal-frame";
import { LiveToday, type TodayTab } from "@/components/today/live-today";
import { loadWeekCalendar } from "@/lib/calendar/data";
import { todayNewsLines } from "@/lib/calendar/events";
import { challengeViewsFor } from "@/lib/dashboard/views";
import { saveDailyEntry, setDayClosed } from "@/lib/journal/actions";
import { closeSummary } from "@/lib/journal/close-summary";
import { loadToday } from "@/lib/journal/data";
import { tryLoadReviews } from "@/lib/grading/reviews";
import { loadDayPlanTemplate } from "@/lib/notebook/data";
import { loadRuleToWatch } from "@/lib/review/live";

const LINKS = { prepare: "/today", close: "/today/close", grade: "/grade", progress: "/progress", trade: "/trades/" };

/** Today (4D-i): Prepare and Close on your own day; Grade is the queue. The frame draws at once. */
export function TodayRoute({ tab }: { tab: TodayTab }) {
  return (
    <JournalFrame active="today" title="Today" icon={<CalendarClock />} context={<StreamedContext><TodayContext pathname={tab === "prepare" ? "/today" : "/today/close"} /></StreamedContext>} collapsed privacyOnly={tab === "close"}>
      <Suspense fallback={<PanelSkeleton label="Loading your day" className="h-[560px]" />}>
        <Loaded tab={tab} />
      </Suspense>
    </JournalFrame>
  );
}

async function Loaded({ tab }: { tab: TodayTab }) {
  const path = tab === "prepare" ? "/today" : "/today/close";
  const data = await loadToday(path);
  if (!data.settings) return <NeedsZone />;
  const [[views, calendar], template, reviews, watch] = await Promise.all([
    tab === "prepare" ? Promise.all([challengeViewsFor(path), loadWeekCalendar(data.settings, new Date(data.now))]) : Promise.resolve([null, null] as const),
    tab === "prepare" ? loadDayPlanTemplate(path) : Promise.resolve(null),
    // Close's summary reads today's stored grades (audit P1-3); null when they couldn't be read.
    tab === "close" ? tryLoadReviews(data.summary.rows.map((t) => t.id)) : Promise.resolve(undefined),
    // The rule picked in your latest weekly review (audit P1-2); null on a failed read.
    tab === "prepare" ? loadRuleToWatch(path, data.today) : Promise.resolve(null),
  ]);
  const tradeGrades = reviews
    ? Object.fromEntries(
        [...reviews.entries()].map(([id, r]) => [
          id,
          {
            letter: r.discretionary ? null : r.aPlus ? ("A+" as const) : r.verdict === "rule-break" ? ("X" as const) : ("A" as const),
            score: r.score ? { passed: r.score.passed, total: r.score.total } : null,
            discretionary: r.discretionary,
            model: r.snapshot?.model.name ?? null,
          },
        ]),
      )
    : undefined;
  return (
    <LiveToday
      tab={tab}
      day={data.today}
      entry={data.entry}
      summary={data.summary}
      close={reviews === undefined ? undefined : reviews === null ? null : closeSummary(data.summary.rows, reviews, data.entry.plan)}
      tradeGrades={tradeGrades}
      carried={tab === "prepare" ? data.carried : null}
      journal={data.journalBy}
      timeZone={data.settings.timeZone}
      template={template}
      screenshots={tab === "prepare" ? <AppAttachmentGallery owner={{ kind: "day", id: data.today }} label="Screenshots" columns={3} className="mt-2" /> : undefined}
      todayCard={
        tab === "prepare" ? (
          <>
            {views ? <TodayCard
              settings={data.settings}
              initialNow={wallTime(new Date(data.now), data.settings.timeZone)}
              accounts={views.map(({ account, view }) => ({ id: account.id, name: account.name, currency: account.currency, active: account.status === "active", view }))}
              links={{ accounts: "/settings/accounts" }}
              openActions={{ save: saveOpenPnl, clear: clearOpenPnl }}
              tradesToday={data.summary.trades}
              blocks={calendar?.status === "ok" ? todayNewsLines(calendar.week, data.settings.sessions).flatMap((l) => (l.blocks ? [{ session: l.blocks, name: l.name }] : [])) : []}
              watch={watch}
              sections
              newsUnchecked={calendar?.status === "not-loaded"}
            /> : <Unread card what="What your accounts can still lose today" detail={`Your risk, trades left and rule to watch are left out too. Check your limits with your firm before you trade.${calendar?.status === "not-loaded" ? " No release calendar yet: check today's news yourself." : ""}`} />}
            {calendar?.status === "error" ? (
              <p role="status" className="card-surface type-label p-5 text-muted-foreground">
                The event calendar couldn&apos;t be read. Your news rules still apply.
              </p>
            ) : calendar ? (
              <TodayCalendar week={calendar.week} sessions={data.settings.sessions} zoneLabel={`times in ${data.settings.timeZone}`} notLoaded={calendar.status === "not-loaded"}
                uncovered={uncoveredReleases(data.settings.news.releases.map((r) => r.key))}
              />
            ) : null}
          </>
        ) : null
      }
      actions={{ saveEntry: saveDailyEntry, setClosed: setDayClosed }}
      links={LINKS}
    />
  );
}
