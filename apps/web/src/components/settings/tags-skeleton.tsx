import { TableRowsSkeleton } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";

/** Settings → Tags while the taxonomy loads: the tabs, then a table of rows (hidden from screen readers). */
export function TagsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <div className="flex items-end justify-between border-b border-border pb-2">
        <div className="flex gap-6">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-5 w-16" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="card-surface flex flex-col gap-4 p-5">
        <Skeleton className="h-9 w-full" />
        <TableRowsSkeleton rows={10} />
      </div>
    </div>
  );
}
