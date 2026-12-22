import { ATTACHMENT_LIMITS } from "@chartemis/core";
import { Unread } from "@/components/unread";

const mb = (bytes: number) => (bytes > 0 && bytes < 100_000 ? "under 0.1 MB" : `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`);

/** The room your screenshots take of the most the app keeps (readiness plan 2.2). */
export function ScreenshotSpace({ space }: { space: { readonly count: number; readonly bytes: number } | null }) {
  const most = ATTACHMENT_LIMITS.totalBytes;
  const nearlyFull = space !== null && space.bytes >= most * 0.8;
  return (
    <section aria-labelledby="space-title" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="space-title" className="type-card-title">
        Screenshot space
      </h2>
      {space ? (
        <>
          <p className="type-body tabular-nums">
            {space.count} {space.count === 1 ? "screenshot" : "screenshots"}, {mb(space.bytes)} of {mb(most)} used
          </p>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full bg-moonlight" style={{ width: `${Math.min(100, (space.bytes / most) * 100)}%` }} />
          </div>
          {nearlyFull ? <p className="type-label text-warn">Nearly full. Back up with every screenshot, then delete the ones you no longer need.</p> : null}
          <p className="type-label text-muted-foreground">Screenshots over 1 MB are made smaller when you add them.</p>
        </>
      ) : (
        <Unread what="The space used" />
      )}
    </section>
  );
}
