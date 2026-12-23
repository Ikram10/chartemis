"use client";

import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BUCKET_TABS, TOOL_TABS, type ReportsTab } from "@/lib/reports/tabs";
import { cn } from "@/lib/utils";
import { ExportPdfButton, PrintSlogan } from "./export-pdf";

export type { BucketTab, ReportsTab, ToolTab } from "@/lib/reports/tabs";

export interface ReportsNavProps {
  readonly tab: ReportsTab;
  readonly category?: string;
  /** "/lab/reports" or "/reports". */
  readonly basePath: string;
  /** The tag categories (in-page pills live inside TagReport; nav uses one "Tags" entry, P1-6 / D5). */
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
  readonly label: string;
  readonly active: boolean;
}

const linkClass = (active: boolean) =>
  cn(
    "type-body flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
    active ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:bg-raised hover:text-foreground",
  );

/** The groups opened this visit, so moving between reports doesn't fold them again. */
let rememberedGroups: ReadonlySet<string> = new Set();

/**
 * Reports navigation (V1.1 P1-3; P1-6 / Decision D5):
 * - Four groups on `lg+`: Summary · Edge (8 items, with one "Tags" entry whose categories sit as
 *   in-page pills inside TagReport) · Review · Tools.
 * - Below `lg`: a compact `"Report: [Name] ▾"` selector with Export PDF beside it.
 */
export function ReportsNav({ tab, category, basePath, categories, tabs = ALL_TABS, query = "", exportPdf = false }: ReportsNavProps) {
  const router = useRouter();
  const q = query ? `?${query}` : "";
  const shows = (t: ReportsTab) => tabs.includes(t);
  const entry = (t: ReportsTab, label: string, path: string = t): Entry => ({
    key: path,
    tab: t,
    path,
    label,
    active: tab === t,
  });

  const firstCategory = categories[0]?.id;
  const tagsPath = firstCategory ? `tags/${firstCategory}` : "tags";

  const groups: { title: string; entries: Entry[] }[] = [
    {
      title: "Summary",
      entries: [entry("performance", "Performance"), entry("overview", "Overview"), entry("calendar", "Calendar")],
    },
    {
      title: "Edge",
      entries: [
        entry("models", "Models and rules"),
        { key: "tags", tab: "tags", path: tagsPath, label: "Tags", active: tab === "tags" },
        ...BUCKET_TABS.map((b) => entry(b.id, b.label)),
      ],
    },
    {
      title: "Review",
      entries: [entry("recaps", "Recaps & Insights"), entry("compare", "Compare")],
    },
    {
      title: "Tools",
      entries: TOOL_TABS.map((b) => entry(b.id, b.label)),
    },
  ];

  const visibleGroups = groups
    .map((g) => ({ title: g.title, entries: g.entries.filter((e) => shows(e.tab)) }))
    .filter((g) => g.entries.length > 0);

  const flatEntries = visibleGroups.flatMap((g) => g.entries);
  const currentEntry = flatEntries.find((e) => e.active) ?? flatEntries[0];
  const activeCategoryLabel = tab === "tags" && category ? categories.find((c) => c.id === category)?.label : undefined;
  const mobileLabel = activeCategoryLabel ? `Tags · ${activeCategoryLabel}` : (currentEntry?.label ?? "Reports");
  const selectItems = flatEntries.map((e) => ({
    value: e.path,
    label: e.active && activeCategoryLabel ? `Report: Tags · ${activeCategoryLabel}` : `Report: ${e.label}`,
  }));

  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(rememberedGroups));

  return (
    <>
      <nav aria-label="Reports" className="relative flex flex-col gap-3 print:hidden">
        {/* Mobile & tablet (<lg): clean selector + Export PDF instead of an overflowing 20-link strip. */}
        <div className="flex flex-wrap items-center gap-2 lg:hidden">
          <div className="min-w-0 flex-1">
            <Select
              items={selectItems}
              value={currentEntry?.path ?? ""}
              onValueChange={(nextPath) => {
                if (!nextPath) return;
                router.push(`${basePath}/${nextPath}${q}` as Route);
              }}
            >
              <SelectTrigger aria-label={`Report: ${mobileLabel}`} className="h-10 w-full justify-between">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {visibleGroups.map((g) => (
                  <SelectGroup key={g.title}>
                    <SelectLabel>{g.title}</SelectLabel>
                    {g.entries.map((e) => (
                      <SelectItem key={e.key} value={e.path}>
                        {e.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
          {exportPdf ? (
            <div className="shrink-0">
              <ExportPdfButton />
            </div>
          ) : null}
        </div>

        {/* Desktop (lg+): four collapsible groups in the left rail. */}
        <div className="hidden flex-col gap-4 lg:flex">
          {visibleGroups.map((g) => {
            const current = g.entries.some((e) => e.active);
            const open = current || opened.has(g.title);
            return (
              <div key={g.title} className="flex flex-col gap-1">
                {current ? (
                  <p className="type-micro flex h-7 items-center gap-1 px-2.5 text-muted-foreground">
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
                    className="type-micro flex h-7 items-center gap-1 rounded-md px-2.5 text-left text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight aria-hidden strokeWidth={1.5} className={cn("size-3.5 transition-transform duration-(--duration-ui)", open && "rotate-90")} />
                    {g.title}
                    {open ? null : (
                      <span className="ml-auto tabular-nums">
                        <span aria-hidden>{g.entries.length}</span>
                        <span className="sr-only">{`, ${g.entries.length} ${g.entries.length === 1 ? "report" : "reports"}`}</span>
                      </span>
                    )}
                  </button>
                )}
                <ul data-tap-group id={`reports-nav-${g.title}`} aria-label={g.title} className={cn("flex flex-col gap-0.5", !open && "hidden")}>
                  {g.entries.map((e) => (
                    <li key={e.key}>
                      <Link href={`${basePath}/${e.path}${q}` as Route} aria-current={e.active ? "page" : undefined} className={linkClass(e.active)}>
                        {e.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        {exportPdf ? (
          <div className="hidden px-1 lg:block">
            <ExportPdfButton />
          </div>
        ) : null}
      </nav>
      {exportPdf ? <PrintSlogan /> : null}
    </>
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
