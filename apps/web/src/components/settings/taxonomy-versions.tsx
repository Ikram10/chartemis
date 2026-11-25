"use client";

import { MODEL_LABELS, type DiffLine, type TagScope, type TaxonomyContent } from "@chartemis/core";
import { ChevronRight, Lock } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MarkdownPreview } from "@/components/models/publish-dialog";
import { PublishedNotice } from "@/components/models/published-notice";
import { CopyForDocs, VersionDiff } from "@/components/models/version-diff";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dateWords } from "@/components/editing/editing";
import { ALL_SCOPES } from "./taxonomy-editor";
import { plainText } from "./plain-text";

export interface TaxonomyVersionRow {
  readonly number: number;
  /** e.g. "Version 2 · edited from version 1 (rubric v3.5)". */
  readonly label: string;
  /** ISO date (YYYY-MM-DD). */
  readonly published: string;
  readonly changeNote: string;
  readonly current: boolean;
  /** A lab sample that was never published, labelled so. */
  readonly sample?: boolean;
}

export interface TaxonomyVersionDetailProps extends TaxonomyVersionRow {
  readonly basePath: string;
  readonly content: TaxonomyContent;
  /** What changed against the version it came from; null for the seeded version 1. */
  readonly compare: { readonly from: string; readonly lines: readonly DiffLine[]; readonly markdown: string } | null;
}

const linkClass = "rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring";
const scopeName = (m: TagScope) => (m === "discretion" ? "Discretion" : MODEL_LABELS[m]);
const scopeText = (models?: readonly TagScope[]) => (models ? models.map(scopeName).join(", ") : ALL_SCOPES);

/** Every published version of the taxonomy, newest first (Q98). Each links to its read-only page. */
export function TaxonomyVersions({ basePath, versions, draftOpen }: { basePath: string; versions: readonly TaxonomyVersionRow[]; draftOpen?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="type-body text-muted-foreground">
        Every model and discretion trade uses the current version. A published version is locked; trades keep the tags they were given.
        {draftOpen ? " A draft is open: Continue draft to carry on." : ""}
      </p>
      <Table>
        <caption className="sr-only">Taxonomy versions</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
            <TableHead>Published</TableHead>
            <TableHead>Change note</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {versions.map((v) => (
            <TableRow key={v.number} className="align-top">
              <TableCell className="py-3 whitespace-nowrap">
                <Link href={`${basePath}/versions/${v.number}` as Route} className="font-medium underline-offset-2 hover:underline">
                  {v.label}
                </Link>
                {v.current ? <span className="type-label ml-2 rounded-sm bg-raised px-1.5 py-0.5 text-muted-foreground">current</span> : null}
                {v.sample ? <span className="type-label ml-2 rounded-sm border border-(--control-border) px-1.5 py-0.5 text-muted-foreground">Sample · not published</span> : null}
              </TableCell>
              <TableCell className="py-3 whitespace-nowrap tabular-nums">{dateWords(v.published)}</TableCell>
              <TableCell className="type-body py-3 whitespace-normal text-muted-foreground">{v.changeNote || "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** One taxonomy version, read only: its note, its diff and every category with its tags. */
export function TaxonomyVersionDetail({ basePath, number, label, published, changeNote, current, sample, content, compare }: TaxonomyVersionDetailProps) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={null}>
        <PublishedNotice number={number} />
      </Suspense>
      <nav aria-label="Breadcrumb" className="type-body flex flex-wrap items-center gap-1.5 text-muted-foreground">
        <Link href={basePath as Route} className={linkClass}>
          Tags
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <Link href={`${basePath}/versions` as Route} className={linkClass}>
          Versions
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <span aria-current="page" className="text-foreground">
          Version {number}
        </span>
      </nav>

      <section aria-labelledby="taxonomy-version-title" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="taxonomy-version-title" className="text-xl font-semibold">
            Tags version {number}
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
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[auto_1fr]">
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">{sample ? "Sample date" : "Published"}</dt>
            <dd className="type-body">{dateWords(published)}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Change note</dt>
            <dd className="type-body">{changeNote || "—"}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="taxonomy-version-changes" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 id="taxonomy-version-changes" className="type-card-title">
              Changes
            </h3>
            <p className="type-body text-muted-foreground">{compare ? `Against ${compare.from}.` : "The first version, seeded from the rubric doc and the playbook. Nothing to compare it with."}</p>
          </div>
          {compare ? <CopyForDocs markdown={compare.markdown} disabled={compare.lines.length === 0} /> : null}
        </div>
        {compare ? (
          <>
            <VersionDiff lines={compare.lines} empty="No changes against the version it came from." />
            {compare.lines.length ? <MarkdownPreview markdown={compare.markdown} /> : null}
          </>
        ) : null}
      </section>

      <section aria-labelledby="taxonomy-version-content" className="card-surface flex flex-col gap-4 p-5">
        <h3 id="taxonomy-version-content" className="type-card-title">
          Categories and tags
        </h3>
        <Table>
          <caption className="sr-only">Categories and tags in version {number}</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Tag</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Used on</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {content.categories.flatMap((c) => [
              <TableRow key={c.id} className="bg-raised/40 align-top">
                <TableCell className="py-2 font-medium whitespace-nowrap" colSpan={2}>
                  {c.label}
                  <span className="type-label ml-2 font-normal text-muted-foreground">
                    {c.tags.length} {c.tags.length === 1 ? "tag" : "tags"}
                  </span>
                </TableCell>
                <TableCell className="py-2 whitespace-nowrap">{scopeText(c.models)}</TableCell>
              </TableRow>,
              ...c.tags.map((t) => (
                <TableRow key={`${c.id}-${t.lineage ?? t.value}`} className="align-top">
                  <TableCell className="py-2 pl-6 whitespace-nowrap">{c.id === "model" ? scopeName(t.value as TagScope) : t.value}</TableCell>
                  <TableCell className="type-body max-w-xl py-2 whitespace-normal text-muted-foreground">{t.description ? plainText(t.description) : "—"}</TableCell>
                  <TableCell className="py-2 whitespace-nowrap">{t.model ? `Setup of ${scopeName(t.model)}` : t.models ? scopeText(t.models) : "As the category"}</TableCell>
                </TableRow>
              )),
            ])}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
