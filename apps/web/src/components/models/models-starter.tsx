import type { Route } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { ModelSlug } from "@/lib/models/slugs";
import { cn } from "@/lib/utils";
import { ModelIcon } from "./model-icon";

/** "—" with words for screen readers: an empty figure is not a zero result. */
function NoData() {
  return (
    <span className="tabular-nums text-muted-foreground">
      —<span className="sr-only"> no data yet</span>
    </span>
  );
}

/**
 * The Models list before any trade: the Gate D empty Models screen (`/lab/empty/models`). Each model
 * with Trades 0 and "—" figures, and one next step (Q20: no slogan).
 */
export function ModelsStarter({ models, basePath }: { models: readonly { slug: ModelSlug; name: string }[]; basePath: string }) {
  const first = models[0];
  return (
    <section aria-labelledby="empty-models" className="card-surface flex flex-col gap-4 p-5">
      <h2 id="empty-models" className="type-card-title">
        Your models
      </h2>
      <ul className="flex flex-col">
        {models.map(({ slug, name }) => (
          <li key={slug} className="flex min-h-12 items-center justify-between gap-3 border-t border-border py-2">
            <Link
              href={`${basePath}/${slug}/rules` as Route}
              className="group inline-flex items-center gap-2 rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ModelIcon slug={slug} className="size-5" />
              {name}
              <ChevronRight aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
            <span className="type-label flex gap-6 text-muted-foreground">
              <span>
                Trades <span className="tabular-nums">0</span>
              </span>
              <span>
                Net <NoData />
              </span>
              <span>
                Win rate <NoData />
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="type-body text-muted-foreground">Your three models are ready with their rubric. Statistics start with the first trade you log against each one.</p>
      {first ? (
        <Link href={`${basePath}/${first.slug}/rules` as Route} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
          View the {first.name} rules
        </Link>
      ) : null}
    </section>
  );
}
