"use client";

import { ChevronDown } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BUCKET_TABS, TOOL_TABS, type ReportsTab } from "@/lib/reports/tabs";
import { cn } from "@/lib/utils";
import { PrintSlogan } from "./export-pdf";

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
}

const ALL_TABS: readonly ReportsTab[] = ["performance", "overview", "tags", "models", ...BUCKET_TABS.map((b) => b.id), ...TOOL_TABS.map((b) => b.id), "compare", "calendar", "recaps"];

/** The groups that open as a drop-down; the others' reports are tabs of their own. */
const MENUS: ReadonlySet<string> = new Set(["Edge", "Tools"]);

interface Entry {
  readonly key: string;
  readonly tab: ReportsTab;
  readonly path: string;
  readonly label: string;
  readonly active: boolean;
}

const tabClass = (active: boolean) =>
  cn(
    "-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md border-b-2 px-3 text-[13px] leading-[18px] outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground aria-expanded:text-foreground",
  );

/**
 * Reports navigation (Ikram, 24 Dec 2026): one row of tabs over the report, once the
 * page has the 768px the longest row needs. The Edge and
 * Tools reports sit in drop-downs, which name the open report when it is one of theirs. Tag categories
 * stay in-page pills inside TagReport (P1-6 / D5). Narrower: a `"Report: [Name] ▾"` selector.
 */
export function ReportsNav({ tab, category, basePath, categories, tabs = ALL_TABS, query = "" }: ReportsNavProps) {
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
      entries: [entry("compare", "Compare"), entry("recaps", "Recaps & Insights")],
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

  const tabLink = (e: Entry) => (
    <li key={e.key}>
      <Link href={`${basePath}/${e.path}${q}` as Route} aria-current={e.active ? "page" : undefined} className={tabClass(e.active)}>
        {e.label}
      </Link>
    </li>
  );

  return (
    <>
      <nav aria-label="Reports" className="@container print:hidden">
        <div className="@3xl:hidden">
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

        <ul className="hidden flex-wrap border-b border-border @3xl:flex">
          {visibleGroups.map((g) => {
            if (!MENUS.has(g.title)) return g.entries.map(tabLink);
            const current = g.entries.find((e) => e.active);
            return (
              <li key={g.title}>
                <DropdownMenu>
                  <DropdownMenuTrigger className={tabClass(current !== undefined)}>
                    {current ? `${g.title}: ${current.label}` : g.title}
                    <ChevronDown aria-hidden strokeWidth={1.5} className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-52">
                    {g.entries.map((e) => (
                      <DropdownMenuItem
                        key={e.key}
                        render={<Link href={`${basePath}/${e.path}${q}` as Route} aria-current={e.active ? "page" : undefined} />}
                        className={cn("min-h-9 px-2.5 text-[13px] pointer-coarse:min-h-11", e.active ? "bg-raised font-medium" : "text-muted-foreground")}
                      >
                        {e.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      </nav>
      <PrintSlogan />
    </>
  );
}

/** The Reports frame: the row of tabs, the report under it. */
export function ReportsLayout({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div>{nav}</div>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </div>
  );
}
