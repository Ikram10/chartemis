import { Suspense } from "react";
import { TodayCard } from "@/components/dashboard/today-card";
import { JournalFrame, NeedsZone } from "@/components/today/journal-frame";
import { LiveToday, type TodayTab } from "@/components/today/live-today";
import { challengeViewsFor } from "@/lib/dashboard/views";
import { saveDailyEntry, setDayClosed } from "@/lib/journal/actions";
import { loadJournal } from "@/lib/journal/data";
import { DAY_PLAN_TEMPLATE } from "@/lib/models/templates";

const LINKS = { prepare: "/today", close: "/today/close", grade: "/grade", progress: "/progress", trade: "/trades/" };

/** Today (4D-i): Prepare and Close on your own day; Grade is the queue. The frame draws at once. */
export function TodayRoute({ tab }: { tab: TodayTab }) {
  return (
    <JournalFrame active={null} title="Today" collapsed>
      <Suspense fallback={<div aria-busy className="card-surface h-[560px]"><span className="sr-only">Loading your day</span></div>}>
        <Loaded tab={tab} />
      </Suspense>
    </JournalFrame>
  );
}

async function Loaded({ tab }: { tab: TodayTab }) {
  const path = tab === "prepare" ? "/today" : "/today/close";
  const data = await loadJournal(path);
  if (!data.settings) return <NeedsZone />;
  const views = tab === "prepare" ? await challengeViewsFor(path) : null;
  return (
    <LiveToday
      tab={tab}
      day={data.today}
      entry={data.entry}
      summary={data.summary}
      journal={data.progress?.today.checks.find((c) => c.rule === "journal-by") ?? null}
      timeZone={data.settings.timeZone}
      template={{ name: DAY_PLAN_TEMPLATE.name, body: DAY_PLAN_TEMPLATE.body }}
      todayCard={
        views ? (
          <TodayCard
            settings={data.settings}
            accounts={views.map(({ account, view }) => ({ id: account.id, name: account.name, currency: account.currency, active: account.status === "active", view }))}
            links={{ accounts: "/settings/accounts" }}
          />
        ) : null
      }
      actions={{ saveEntry: saveDailyEntry, setClosed: setDayClosed }}
      links={LINKS}
    />
  );
}
