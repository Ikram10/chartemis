"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { ExportPdfButton, PrintSlogan } from "./export-pdf";
import { cn } from "@/lib/utils";

import { BUCKET_TABS, TOOL_TABS, type ReportsTab } from "@/lib/reports/tabs";

export type { BucketTab, ReportsTab, ToolTab } from "@/lib/reports/tabs";

export interface ReportsNavProps {
  readonly tab: ReportsTab;
  readonly category?: string;
  /** "/lab/reports" or "/reports". */
  readonly basePath: string;
  /** The tag reports, listed under Edge. */
  readonly categories: readonly { readonly id: string; readonly label: string }[];
  /** Tabs shown; the live app hides the ones not built yet (3R-iv). */
  readonly tabs?: readonly ReportsTab[];
  /** Query to carry across tabs (the URL's filters and date range). */
  readonly query?: string;
  /** Show Export PDF (the lab; the live pages from 5F-ii). */
  readonly exportPdf?: boolean;
}

const ALL_TABS: readonly ReportsTab[] = ["performance", "overview", "tags", "models", ...BUCKET_TABS.map((b) => b.id), ...TOOL_TABS.map((b) => b.id), "compare", "calendar", "recaps"];

interface Entry {
  readonly key: string;
  readonly tab: ReportsTab;
  readonly path: string;
  readonly label: ReactNode;
  readonly active: boolean;
  readonly indent?: boolean;
}

const linkClass = (active: boolean, indent = false) =>
  cn(
    "type-body flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
    indent && "lg:pl-5",
    active ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:bg-raised hover:text-foreground",
  );

/**
 * Reports navigation (V1.1 P1-3, v1-trader-review §4): one left sub-nav in four groups, Summary ·
 * Edge · Review · Tools, in place of the tab row and its two menus, so every report is one click away
 * and the one you are on is named. Below `lg` the same links scroll in one row.
 */
/** The groups opened this visit, so moving between reports doesn't fold them again. */
let rememberedGroups: ReadonlySet<string> = new Set();

export function ReportsNav({ tab, category, basePath, categories, tabs = ALL_TABS, query = "", exportPdf = false }: ReportsNavProps) {
  const q = query ? `?${query}` : "";
  const shows = (t: ReportsTab) => tabs.includes(t);
  const entry = (t: ReportsTab, label: ReactNode, path: string = t): Entry => ({ key: path, tab: t, path, label, active: tab === t && t !== "tags" });

  const groups: { title: string; entries: Entry[] }[] = [
    { title: "Summary", entries: [entry("performance", "Performance"), entry("overview", "Overview"), entry("calendar", "Calendar")] },
    {
      title: "Edge",
      entries: [
        entry("models", "Models and rules"),
        ...categories.map((c) => ({ key: `tags/${c.id}`, tab: "tags" as const, path: `tags/${c.id}`, label: c.label, active: tab === "tags" && category === c.id, indent: true })),
        ...BUCKET_TABS.map((b) => entry(b.id, b.label)),
      ],
    },
    {
      title: "Review",
      entries: [
        entry(
          "recaps",
          <>
            Recaps &amp; Insights
          </>,
        ),
        entry("compare", "Compare"),
      ],
    },
    { title: "Tools", entries: TOOL_TABS.map((b) => entry(b.id, b.label)) },
  ];

  // UI upgrade PR 4 (Ikram, 10 Dec 2026): from `lg` only the group you are in stays open; the others
  // fold to their title, one click to open. Below `lg` every link stays in the one scrolling row.
  // Groups you opened stay open as you move between reports (kept for this visit, not stored).
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(rememberedGroups));
  return (
    <>
      <nav aria-label="Reports" className="relative flex flex-col gap-3 print:hidden max-lg:-mx-1 max-lg:overflow-x-auto max-lg:pb-1">
        <div className="flex gap-4 max-lg:flex-row lg:flex-col">
          {groups.map((g) => {
            const shown = g.entries.filter((e) => shows(e.tab));
            if (!shown.length) return null;
            const tagsHere = shown.some((e) => e.tab === "tags");
            return (
              <div key={g.title} className="flex shrink-0 gap-1 max-lg:flex-row max-lg:items-center lg:flex-col">
                {(() => {
                  const current = shown.some((e) => e.active);
                  const open = current || opened.has(g.title);
                  return (
                    <>
                      <p className="type-micro px-2.5 text-muted-foreground lg:hidden max-lg:sr-only">{g.title}</p>
                      {current ? (
                        // The group you are in stays open: a plain heading, not a control that can't act.
                        <p className="type-micro flex h-7 items-center gap-1 px-2.5 text-muted-foreground max-lg:hidden">
                          <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5 rotate-90" />
                          {g.title}
                        </p>
                      ) : (
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={`reports-nav-${g.title}`}
                        onClick={() =>
                          setOpened((o) => {
                            const next = new Set(o);
                            if (next.has(g.title)) next.delete(g.title);
                            else next.add(g.title);
                            rememberedGroups = next;
                            return next;
                          })
                        }
                        className="type-micro flex h-7 items-center gap-1 rounded-md px-2.5 text-left text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-lg:hidden"
                      >
                        <ChevronRight aria-hidden strokeWidth={1.5} className={cn("size-3.5 transition-transform duration-(--duration-ui)", open && "rotate-90")} />
                        {g.title}
                        {open ? null : (
                          <span className="ml-auto tabular-nums">
                            <span aria-hidden>{shown.length}</span>
                            <span className="sr-only">{`, ${shown.length} ${shown.length === 1 ? "report" : "reports"}`}</span>
                          </span>
                        )}
                      </button>
                      )}
                      <GroupLinks id={`reports-nav-${g.title}`} label={g.title} open={open}>

                  {shown.map((e, i) => (
                    <li key={e.key}>
                      {/* "Tags" heads the tag reports, so each one reads as part of it. */}
                      {tagsHere && e.tab === "tags" && shown[i - 1]?.tab !== "tags" ? <p className="type-micro px-2.5 pt-1 pb-0.5 text-muted-foreground max-lg:hidden">Tags</p> : null}
                      <Link href={`${basePath}/${e.path}${q}`} aria-current={e.active ? "page" : undefined} className={linkClass(e.active, e.indent)}>
                        {e.tab === "tags" ? <span className="lg:hidden">Tags: </span> : null}
                        {e.label}
                      </Link>
                    </li>
                  ))}
                      </GroupLinks>
                    </>
                  );
                })()}
              </div>
            );
          })}
        </div>
        {exportPdf ? (
          <div className="px-1 max-lg:hidden">
            <ExportPdfButton />
          </div>
        ) : null}
      </nav>
      {exportPdf ? <PrintSlogan /> : null}
    </>
  );
}

/** A group's links: always shown in the row below `lg`; folded from `lg` unless open. */
function GroupLinks({ id, label, open, children }: { id: string; label: string; open: boolean; children: ReactNode }) {
  return (
    <ul id={id} aria-label={label} className={cn("flex gap-0.5 max-lg:flex-row lg:flex-col", !open && "lg:hidden")}>
      {children}
    </ul>
  );
}

/** The Reports frame: the sub-nav on the left from `lg`, the report beside it. */
export function ReportsLayout({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-20">{nav}</div>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </div>
  );
}
