"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { TAG_CATEGORIES } from "@/lab/reports-data";

export type ReportsTab = "performance" | "overview" | "tags";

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
      {["Compare", "Calendar", "Recaps & Insights"].map((label) => (
        <Tooltip key={label}>
          <TooltipTrigger render={<span aria-disabled="true" tabIndex={0} className={cn(tabClass(false), "cursor-not-allowed opacity-70 hover:text-muted-foreground")} />}>
            {label}
          </TooltipTrigger>
          <TooltipContent>Comes in the next lab step</TooltipContent>
        </Tooltip>
      ))}
    </nav>
  );
}
