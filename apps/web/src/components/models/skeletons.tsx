import { Skeleton } from "@/components/ui/skeleton";

/**
 * Placeholders the same shape as the Models pages, so nothing jumps when the data arrives. The
 * shapes are hidden from screen readers; each says once, in words, what is loading.
 */

function Loading({ what }: { what: string }) {
  return (
    <span role="status" className="sr-only">
      Loading {what}
    </span>
  );
}

/** The "Your models" card: title, three model rows, the note and the button. */
export function ModelsStarterSkeleton() {
  return (
    <div className="card-surface flex flex-col gap-4 p-5">
      <Loading what="your models" />
      <div aria-hidden className="flex flex-col gap-4">
        <Skeleton className="h-6 w-32" />
        <div className="flex flex-col">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-12 items-center justify-between gap-3 border-t border-border py-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-[18px] w-64" />
            </div>
          ))}
        </div>
        <Skeleton className="h-5 w-full max-w-xl" />
        <Skeleton className="h-8 w-40 rounded-md" />
      </div>
    </div>
  );
}

/** A model's breadcrumb and header card. */
export function ModelHeaderSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <Skeleton className="h-5 w-40" />
      <div className="card-surface flex flex-col gap-5 p-5">
        <div className="flex items-center gap-3">
          <Skeleton className="size-6 rounded-md" />
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-5 w-36" />
        </div>
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div className="flex flex-col gap-1">
            <Skeleton className="h-[18px] w-20" />
            <Skeleton className="h-10 w-16" />
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col gap-1">
              <Skeleton className="h-[18px] w-20" />
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </div>
        <Skeleton className="h-[18px] w-80" />
      </div>
    </div>
  );
}

/** The tab bar, while the model's path is read. */
export function ModelTabsSkeleton() {
  return (
    <div aria-hidden className="flex gap-6 border-b border-border pb-2.5">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <Skeleton key={i} className="h-5 w-20" />
      ))}
    </div>
  );
}

/** One tab's content: two cards side by side for Overview, a tall card for Rules, one card for the rest. */
export function ModelTabSkeleton({ tab }: { tab: string }) {
  const rows = tab === "rules" ? 5 : 3;
  return (
    <div className={tab === "overview" ? "grid grid-cols-1 gap-6 xl:grid-cols-2" : "flex flex-col gap-6"}>
      <Loading what={tab === "overview" ? "the overview" : `the ${tab} tab`} />
      {(tab === "overview" ? [0, 1] : [0]).map((card) => (
        <div key={card} aria-hidden className="card-surface flex flex-col gap-4 p-5">
          <Skeleton className="h-6 w-28" />
          {Array.from({ length: rows }, (_, i) => (
            <Skeleton key={i} className={tab === "rules" ? "h-20 w-full" : "h-12 w-full"} />
          ))}
        </div>
      ))}
    </div>
  );
}
