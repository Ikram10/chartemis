import type { Route } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WeekReview } from "@/components/review/week-review";
import { AppShell } from "@/components/shell/app-shell";
import { EmptyState, PanelSkeleton } from "@/components/states";
import { NeedsZone } from "@/components/today/journal-frame";
import { buttonVariants } from "@/components/ui/button";
import { saveWeeklyReview } from "@/lib/review/actions";
import { loadWeekReview, reviewHref } from "@/lib/review/live";
import { periodPack } from "@/lib/review-pack/actions";
import { parseMonday, weekLabels } from "@/lib/review/week";

/** The weekly review on your own data (audit P1-2); `week` null = the newest week you can review. */
export function LiveReviewPage({ week }: { week: Promise<string | null> }) {
  return (
    <AppShell active="review" variant="app">
      <Suspense fallback={<ReviewSkeleton />}>
        <Loaded week={week} />
      </Suspense>
    </AppShell>
  );
}

async function Loaded({ week }: { week: Promise<string | null> }) {
  const raw = await week;
  const monday = raw === null ? null : parseMonday(raw);
  if (raw !== null && !monday) notFound();
  const data = await loadWeekReview("/review", monday);
  if (data.kind === "needs-zone") return <NeedsZone />;
  if (data.kind === "not-yet")
    return (
      <EmptyState
        title="This week isn't ready to review yet"
        description="A week can be reviewed from its Friday."
        action={
          <Link href={reviewHref(data.latest) as Route} className={buttonVariants()}>
            Review the {weekLabels(data.latest).label.replace(/^Week/, "week")}
          </Link>
        }
      />
    );
  return (
    <div className="flex flex-col gap-4">
      {data.partial ? <p className="type-label text-warn">{data.partial}</p> : null}
      <WeekReview review={data.review} onSave={saveWeeklyReview} pack={periodPack.bind(null, "week", data.review.monday)} />
      {data.notes.length ? (
        <ul className="type-label flex flex-col gap-1 text-muted-foreground">
          {data.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ReviewSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-5">
      <span className="sr-only">Loading your weekly review</span>
      <div aria-hidden className="h-14" />
      <PanelSkeleton shape="line" className="h-10" />
      <div aria-hidden className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,440px)]">
        <PanelSkeleton className="h-[520px]" />
        <PanelSkeleton className="h-[420px]" />
      </div>
    </div>
  );
}
