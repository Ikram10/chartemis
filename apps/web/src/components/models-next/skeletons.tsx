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

/** "Your models": title, controls, a header row and three rows. */
export function ModelsListSkeleton() {
  return (
    <div className="card-surface flex flex-col gap-4 p-5">
      <Loading what="your models" />
      <div aria-hidden className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-32" />
          <Skeleton variant="outline" className="h-9 w-56 rounded-md" />
        </div>
        <div className="flex flex-col">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-12 items-center justify-between gap-3 border-t border-border py-2">
              <Skeleton className="my-[5px] h-2.5 w-48" />
              <Skeleton className="my-1 h-2.5 w-80" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A model's breadcrumb, title, figures, tabs and the first rule group. */
export function ModelPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Loading what="the model" />
      <div aria-hidden className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="my-[3px] h-2.5 w-16" />
          <Skeleton variant="outline" className="h-8 w-56" />
        </div>
        <Skeleton className="my-[5px] h-2.5 w-96" />
        <div className="flex gap-6 border-b border-border pb-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="my-[5px] h-2.5 w-16" />
          ))}
        </div>
        <div className="card-surface flex flex-col gap-3 p-5">
          <Skeleton className="h-6 w-48" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton variant="outline" key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** The tag library: the status bar and two category cards. */
export function TagLibrarySkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Loading what="your tags" />
      <div aria-hidden className="flex flex-col gap-4">
        <Skeleton variant="outline" className="h-9 w-full" />
        {[0, 1].map((i) => (
          <div key={i} className="card-surface flex flex-col gap-3 p-5">
            <Skeleton variant="outline" className="h-7 w-64" />
            {[0, 1, 2].map((j) => (
              <Skeleton variant="outline" key={j} className="h-8 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
