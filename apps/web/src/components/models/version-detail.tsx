"use client";

import { OUTCOME_SCOPE_LABELS, RUBRIC_STARS, type DiffLine, type StrategyContent } from "@chartemis/core";
import { ChevronRight, Lock } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ModelSlug } from "@/lib/models/slugs";
import { ModelIcon } from "./model-icon";
import { MarkdownPreview } from "./publish-dialog";
import { CopyForDocs, VersionDiff } from "./version-diff";

export interface VersionDetailProps {
  readonly slug: ModelSlug;
  readonly name: string;
  readonly basePath: string;
  readonly number: number;
  /** e.g. "Version 2 · edited from version 1 (rubric v3.5)". */
  readonly label: string;
  /** ISO date (YYYY-MM-DD). */
  readonly published: string;
  readonly changeNote: string;
  readonly current: boolean;
  readonly reviews: number;
  /** A lab sample that was never published, labelled so. */
  readonly sample?: boolean;
  /** Opened straight after publishing: says so, with the next step. */
  readonly justPublished?: boolean;
  /** What the version holds. */
  readonly content: StrategyContent;
  /** What changed against the version it came from; null for the seeded version 1. */
  readonly compare: { readonly from: string; readonly lines: readonly DiffLine[]; readonly markdown: string } | null;
}

const dateLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const linkClass = "rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring";

function Card({ id, title, description, action, children }: { id: string; title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 id={id} className="type-card-title">
            {title}
          </h3>
          {description ? <p className="type-body text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One published version, read only (Phase 3C): its note, the reviews graded on it, what it holds, and its diff. */
export function VersionDetail({ slug, name, basePath, number, label, published, changeNote, current, reviews, sample, justPublished, content, compare }: VersionDetailProps) {
  return (
    <div className="flex flex-col gap-6">
      {justPublished ? (
        <p role="status" className="type-body rounded-md bg-raised px-4 py-3">
          Version {number} published and locked. Copy the changes for the docs and the claude.ai Trading project below.
        </p>
      ) : null}
      <nav aria-label="Breadcrumb" className="type-body flex flex-wrap items-center gap-1.5 text-muted-foreground">
        <Link href={basePath as Route} className={linkClass}>
          Models
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <Link href={`${basePath}/${slug}` as Route} className={linkClass}>
          {name}
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <Link href={`${basePath}/${slug}/versions` as Route} className={linkClass}>
          Versions
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <span aria-current="page" className="text-foreground">
          Version {number}
        </span>
      </nav>

      <section aria-labelledby="version-title" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <ModelIcon slug={slug} className="size-6" />
          <h2 id="version-title" className="text-xl font-semibold">
            {name}
          </h2>
          <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">
            {label}
            {current ? " · current" : ""}
          </span>
          {sample ? <span className="type-label rounded-sm border border-(--control-border) px-2 py-0.5 text-muted-foreground">Sample · not published</span> : null}
          <span className="type-label ml-auto inline-flex items-center gap-1 text-muted-foreground">
            <Lock aria-hidden strokeWidth={1.5} className="size-3" />
            {sample ? "Shown as it would be once published: read only" : "Published versions are read only"}
          </span>
        </div>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[auto_auto_1fr]">
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">{sample ? "Sample date" : "Published"}</dt>
            <dd className="type-body">{dateLabel(published)}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Reviews graded on it</dt>
            <dd className="type-body tabular-nums">{reviews}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Change note</dt>
            <dd className="type-body">{changeNote || "—"}</dd>
          </div>
        </dl>
      </section>

      <Card
        id="version-changes"
        title="Changes"
        description={compare ? `Against ${compare.from}.` : "The first version, seeded from the rubric doc. Nothing to compare it with."}
        action={compare ? <CopyForDocs markdown={compare.markdown} disabled={compare.lines.length === 0} /> : undefined}
      >
        {compare ? (
          <>
            <VersionDiff lines={compare.lines} empty="No changes against the version it came from." />
            {compare.lines.length ? <MarkdownPreview markdown={compare.markdown} /> : null}
          </>
        ) : null}
      </Card>

      <Card id="version-rubric" title="Rubric" description="The criteria reviews on this version are graded against.">
        <ol className="flex flex-col">
          {RUBRIC_STARS.map(({ star, numeral, name: starName }) => (
            <li key={star} className="border-t border-border py-3 first:border-t-0 first:pt-0">
              <p className="font-medium">
                <span className="text-muted-foreground">{numeral}</span> {starName}
              </p>
              <p className="type-body mt-1 whitespace-pre-wrap text-muted-foreground">{content.criteria[star]}</p>
            </li>
          ))}
        </ol>
        <p className="type-label text-muted-foreground">The DXY direction check and the A+ note come from the current rubric doc and are not part of a version.</p>
      </Card>

      <Card id="version-fails" title="Automatic fails">
        {content.automaticFails.length ? (
          <ul className="flex flex-col">
            {content.automaticFails.map((f) => (
              <li key={f.key} className="type-body flex flex-wrap items-baseline justify-between gap-2 border-t border-border py-2 first:border-t-0 first:pt-0">
                <span>{f.label}</span>
                <span className="type-label text-muted-foreground">adds {f.mistakeTag}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-body text-muted-foreground">None on this version.</p>
        )}
      </Card>

      <Card id="version-checklist" title="Checklist">
        {content.checklist.length ? (
          <ol className="flex flex-col gap-3">
            {content.checklist.map((g) => (
              <li key={g.title} className="flex flex-col gap-1">
                <p className="type-body font-medium">{g.title}</p>
                {g.rules.length ? (
                  <ul className="flex flex-col gap-0.5 pl-4">
                    {g.rules.map((r) => (
                      <li key={r.title} className="type-body flex flex-wrap items-baseline justify-between gap-2">
                        <span>{r.title}</span>
                        <span className="type-label text-muted-foreground">{OUTCOME_SCOPE_LABELS[r.scope]}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="type-label pl-4 text-muted-foreground">No rules.</p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="type-body text-muted-foreground">No checklist on this version.</p>
        )}
      </Card>
    </div>
  );
}
