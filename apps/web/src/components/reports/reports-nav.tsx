"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { OwlGlyph } from "@/components/glyphs/glyphs";
import { cn } from "@/lib/utils";

export type BucketTab = "day-time" | "symbols" | "risk" | "wins-losses" | "psychology";
export type ReportsTab = "performance" | "overview" | "tags" | "models" | BucketTab | "compare" | "calendar" | "recaps";

/** The bucket reports under the Reports menu (5D), in menu order. */
export const BUCKET_TABS: readonly { readonly id: BucketTab; readonly label: string }[] = [
  { id: "day-time", label: "Day & time" },
  { id: "symbols", label: "Symbols" },
  { id: "risk", label: "Risk" },
  { id: "wins-losses", label: "Wins vs losses" },
  { id: "psychology", label: "Mood & psychology" },
];
const isBucketTab = (t: ReportsTab): t is BucketTab => BUCKET_TABS.some((b) => b.id === t);

export interface ReportsNavProps {
  readonly tab: ReportsTab;
  readonly category?: string;
  /** "/lab/reports" or "/reports". */
  readonly basePath: string;
  /** The tag reports under the Reports menu. */
  readonly categories: readonly { readonly id: string; readonly label: string }[];
  /** Tabs shown; the live app hides the ones not built yet (3R-iv). */
  readonly tabs?: readonly ReportsTab[];
  /** Query to carry across tabs (the URL's filters and date range). */
  readonly query?: string;
}

const ALL_TABS: readonly ReportsTab[] = ["performance", "overview", "tags", "models", ...BUCKET_TABS.map((b) => b.id), "compare", "calendar", "recaps"];

const tabClass = (active: boolean) =>
  cn(
    "inline-flex h-9 items-center gap-1 border-b-2 px-1 text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
    active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
  );

/**
 * Reports tabs (design-direction §2.8): Performance · Overview · Reports ▾ · Compare · Calendar ·
 * Recaps & Insights. The Reports menu lists the tag reports (TradeZella's list is not captured);
 */
export function ReportsNav({ tab, category, basePath, categories, tabs = ALL_TABS, query = "" }: ReportsNavProps) {
  const router = useRouter();
  const current = categories.find((c) => c.id === category);
  const q = query ? `?${query}` : "";
  const href = (path: string) => `${basePath}/${path}${q}`;
  const shows = (t: ReportsTab) => tabs.includes(t);
  const inMenu = tab === "tags" || tab === "models" || isBucketTab(tab);
  const bucket = BUCKET_TABS.find((b) => b.id === tab);
  return (
    <nav aria-label="Reports" className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-border">
      <Link href={href("performance")} aria-current={tab === "performance" ? "page" : undefined} className={tabClass(tab === "performance")}>
        Performance
      </Link>
      <Link href={href("overview")} aria-current={tab === "overview" ? "page" : undefined} className={tabClass(tab === "overview")}>
        Overview
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger aria-current={inMenu ? "page" : undefined} className={tabClass(inMenu)}>
          {tab === "tags" && current ? `Reports: Tags · ${current.label}` : tab === "models" ? "Reports: Models and rules" : bucket ? `Reports: ${bucket.label}` : "Reports"}
          <ChevronDown aria-hidden strokeWidth={1.5} className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {shows("models") ? <DropdownMenuItem onClick={() => router.push(href("models") as never)}>Models and rules</DropdownMenuItem> : null}
          {BUCKET_TABS.filter((b) => shows(b.id)).map((b) => (
            <DropdownMenuItem key={b.id} onClick={() => router.push(href(b.id) as never)}>
              {b.label}
            </DropdownMenuItem>
          ))}
          {categories.map((c) => (
            <DropdownMenuItem key={c.id} onClick={() => router.push(href(`tags/${c.id}`) as never)}>
              Tags: {c.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {shows("compare") ? (
        <Link href={href("compare")} aria-current={tab === "compare" ? "page" : undefined} className={tabClass(tab === "compare")}>
          Compare
        </Link>
      ) : null}
      {shows("calendar") ? (
        <Link href={href("calendar")} aria-current={tab === "calendar" ? "page" : undefined} className={tabClass(tab === "calendar")}>
          Calendar
        </Link>
      ) : null}
      {shows("recaps") ? (
        <Link href={href("recaps")} aria-current={tab === "recaps" ? "page" : undefined} className={tabClass(tab === "recaps")}>
          {/* The owl marks automatic insights (design-direction §6). */}
          <OwlGlyph size={16} aria-hidden className="text-bronze" /> Recaps &amp; Insights
        </Link>
      ) : null}
    </nav>
  );
}
