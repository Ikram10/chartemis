import { Skeleton } from "@/components/ui/skeleton";

/** A settings card of switch rows: a title, then rows of a switch and two lines of text. */
function ToggleRowsCardSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden className="card-surface flex flex-col gap-4 p-5">
      <Skeleton className="my-[5px] h-2.5 w-40" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-start gap-3">
          <Skeleton className="h-5 w-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="my-[3px] h-2.5 w-56 max-w-full" />
            <Skeleton className="my-[3px] h-2.5 w-80 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** What a settings page shows while your settings load: the save strip, then cards of rows. */
export function AppSettingsSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="flex h-8 items-center justify-between gap-3">
        <Skeleton className="my-[3px] h-2.5 w-32" />
        <div className="flex gap-2">
          <Skeleton variant="outline" className="h-8 w-44" />
          <Skeleton variant="outline" className="h-8 w-20" />
        </div>
      </div>
      <ToggleRowsCardSkeleton rows={4} />
      <ToggleRowsCardSkeleton rows={2} />
    </div>
  );
}
