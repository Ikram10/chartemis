import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A page's title (Ikram, 9 Dec 2026: "Icon tile + live context line"): the page's sidebar icon in a
 * raised tile, the title, and one muted line of live context that never repeats the page's hero
 * figure. Server-safe, so the frames and the client `PageHeader` share it. The icon is an element
 * (a server page can't pass a component to a client one). `wrapContext` keeps a sentence whole, such
 * as a Settings page's description.
 */
export function PageTitle({ title, icon, context, wrapContext = false, compact, className, id }: { title: ReactNode; icon?: ReactNode; context?: ReactNode; wrapContext?: boolean; compact?: boolean; className?: string; id?: string }) {
  return (
    <div className={cn("flex min-h-12 min-w-0 items-center gap-3", className)}>
      {icon ? <PageIcon>{icon}</PageIcon> : null}
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 id={id} className={cn("type-page-title transition-[font-size] duration-(--duration-ui)", compact && "md:text-lg md:leading-[30px]")}>
          {title}
        </h1>
        {context ? <p className={cn("type-label text-muted-foreground tabular-nums print:hidden", !wrapContext && "sm:truncate")}>{context}</p> : null}
      </div>
    </div>
  );
}

/** The page's sidebar icon in a raised tile, so a page has a mark of its own beside its name. */
export function PageIcon({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-surface text-foreground shadow-card print:hidden [&>svg]:size-5 [&>svg]:stroke-[1.5]">
      {children}
    </span>
  );
}

/**
 * A context line that needs data: it streams in behind a blank line of the same height, so the
 * title never moves. A line that can't be read simply stays blank (the line is optional).
 */
export function StreamedContext({ children }: { children: ReactNode }) {
  return <Suspense fallback={<span aria-hidden>&nbsp;</span>}>{children}</Suspense>;
}
