import { Droplets, Layers, Zap, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ModelSlug } from "@/lib/models/slugs";

/** One Lucide icon per model: liquidity for SLQ, stacked structure for Traditional SMC, the M5 liquidation for SMC 2.0. */
const ICONS: Readonly<Record<ModelSlug, LucideIcon>> = { slq: Droplets, "traditional-smc": Layers, "smc-2-0": Zap };

export function ModelIcon({ slug, className }: { slug: ModelSlug; className?: string }) {
  const Icon = ICONS[slug];
  return <Icon aria-hidden strokeWidth={1.5} className={cn("size-4 shrink-0 text-bronze", className)} />;
}
