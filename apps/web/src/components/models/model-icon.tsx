import { Droplets, Layers, Layers2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ModelSlug } from "@/lab/models-data";

/** One Lucide icon per model: liquidity sweeps for SLQ, stacked structure for the two SMC models. */
const ICONS: Readonly<Record<ModelSlug, LucideIcon>> = { slq: Droplets, "traditional-smc": Layers, "smc-2-0": Layers2 };

export function ModelIcon({ slug, className }: { slug: ModelSlug; className?: string }) {
  const Icon = ICONS[slug];
  return <Icon aria-hidden strokeWidth={1.5} className={cn("size-4 shrink-0 text-bronze", className)} />;
}
