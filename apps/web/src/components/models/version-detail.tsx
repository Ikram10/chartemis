"use client";

import type { DiffLine } from "@chartemis/core";
import { ChevronRight, Lock } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ModelSlug } from "@/lib/models/slugs";
import { ModelIcon } from "./model-icon";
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
  /** A lab sample, labelled so. */
  readonly sample?: boolean;
  /** What changed against the version it came from; null for the seeded version 1. */
  readonly compare: { readonly from: string; readonly lines: readonly DiffLine[]; readonly markdown: string } | null;
}

const dateLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** One published version, read only (Phase 3C): its note, the reviews graded on it, and its diff. */
export function VersionDetail({ slug, name, basePath, number, label, published, changeNote, current, reviews, sample, compare }: VersionDetailProps) {
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="type-body flex flex-wrap items-center gap-1.5 text-muted-foreground">
        <Link href={basePath as Route} className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          Models
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <Link href={`${basePath}/${slug}` as Route} className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          {name}
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <Link href={`${basePath}/${slug}/versions` as Route} className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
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
          <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">{label}</span>
          {current ? <span className="type-label text-muted-foreground">current</span> : null}
          {sample ? <span className="type-label rounded-sm border border-border px-2 py-0.5 text-muted-foreground">Sample</span> : null}
          <span className="type-label ml-auto inline-flex items-center gap-1 text-muted-foreground">
            <Lock aria-hidden strokeWidth={1.5} className="size-3" />
            Published versions are read only
          </span>
        </div>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[auto_auto_1fr]">
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Published</dt>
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

      <section aria-labelledby="version-changes" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 id="version-changes" className="type-card-title">
              Changes
            </h3>
            <p className="type-body text-muted-foreground">{compare ? `Against ${compare.from}.` : "The first version, seeded from the rubric doc. Nothing to compare it with."}</p>
          </div>
          {compare ? <CopyForDocs markdown={compare.markdown} disabled={compare.lines.length === 0} /> : null}
        </div>
        {compare ? <VersionDiff lines={compare.lines} empty="No changes against the version it came from." /> : null}
      </section>
    </div>
  );
}
