"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { OwlGlyph } from "@/components/glyphs/glyphs";
import { cn } from "@/lib/utils";
import { TAG_CATEGORIES } from "@/lab/reports-data";

export type ReportsTab = "performance" | "overview" | "tags" | "compare" | "calendar" | "recaps";

const tabClass = (active: boolean) =>
  cn(
    "inline-flex h-9 items-center gap-1 border-b-2 px-1 text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
    active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
  );

/**
 * Reports tabs (design-direction §2.8): Performance · Overview · Reports ▾ · Compare · Calendar ·
 * Recaps & Insights. The Reports menu lists the tag reports (TradeZella's list is not captured);
 * Compare, Calendar and Recaps arrive in the next lab step.
 */
export function ReportsNav({ tab, category }: { tab: ReportsTab; category?: string }) {
  const router = useRouter();
  const current = TAG_CATEGORIES.find((c) => c.id === category);
  return (
    <nav aria-label="Reports" className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-border">
      <Link href="/lab/reports/performance" aria-current={tab === "performance" ? "page" : undefined} className={tabClass(tab === "performance")}>
        Performance
      </Link>
      <Link href="/lab/reports/overview" aria-current={tab === "overview" ? "page" : undefined} className={tabClass(tab === "overview")}>
        Overview
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger aria-current={tab === "tags" ? "page" : undefined} className={tabClass(tab === "tags")}>
          {tab === "tags" && current ? `Reports: Tags · ${current.label}` : "Reports"}
          <ChevronDown aria-hidden strokeWidth={1.5} className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {TAG_CATEGORIES.map((c) => (
            <DropdownMenuItem key={c.id} onClick={() => router.push(`/lab/reports/tags/${c.id}`)}>
              Tags: {c.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Link href="/lab/reports/compare" aria-current={tab === "compare" ? "page" : undefined} className={tabClass(tab === "compare")}>
        Compare
      </Link>
      <Link href="/lab/reports/calendar" aria-current={tab === "calendar" ? "page" : undefined} className={tabClass(tab === "calendar")}>
        Calendar
      </Link>
      <Link href="/lab/reports/recaps" aria-current={tab === "recaps" ? "page" : undefined} className={tabClass(tab === "recaps")}>
        {/* The owl marks automatic insights (design-direction §6). */}
        <OwlGlyph size={16} aria-hidden className="text-bronze" /> Recaps &amp; Insights
      </Link>
    </nav>
  );
}
