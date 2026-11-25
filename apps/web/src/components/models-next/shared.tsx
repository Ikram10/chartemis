"use client";

import { Target } from "lucide-react";
import { ModelIcon, type ModelSlug } from "@/components/models/model-icon";
import { cn } from "@/lib/utils";

/** Template key → the icon of the model it seeds. */
const ICON_OF_TEMPLATE: Readonly<Record<string, ModelSlug>> = { slq: "slq", smc: "traditional-smc", "smc-2-0": "smc-2-0" };

/** A model's icon: its template's own, or a plain target for models you built yourself. */
export function NextModelIcon({ templateKey, className }: { templateKey: string | null; className?: string }) {
  const slug = templateKey ? ICON_OF_TEMPLATE[templateKey] : undefined;
  if (slug) return <ModelIcon slug={slug} className={className} />;
  return <Target aria-hidden strokeWidth={1.5} className={cn("size-4 shrink-0 text-bronze", className)} />;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "4 of 5" when the pass mark lands on a whole number of the model's graded sections, else a %. */
export function passMarkLabel(passMark: number | null, sections: number): string {
  if (passMark === null) return "None";
  const count = passMark * sections;
  if (sections > 0 && Math.abs(count - Math.round(count)) < 1e-9) return `${Math.round(count)} of ${sections}`;
  return `${Math.round(passMark * 100)}%`;
}
