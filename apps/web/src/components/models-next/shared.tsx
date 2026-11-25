"use client";

import type { ModelTemplateKey } from "@chartemis/core";
import { Target } from "lucide-react";
import { ModelIcon } from "@/components/models/model-icon";
import { cn } from "@/lib/utils";
import { SLUG_OF_TEMPLATE } from "@/lab/next-models-data";

/** 3R-i-b lab paths. 3R-i-c moves these screens to /models and /settings/tags. */
export const NEXT_MODELS_PATH = "/lab/next/models";
export const NEXT_TAGS_PATH = "/lab/next/settings/tags";

/** A model's icon: the template's own, or a plain target for models you built yourself. */
export function NextModelIcon({ templateKey, className }: { templateKey: ModelTemplateKey | null; className?: string }) {
  if (templateKey) return <ModelIcon slug={SLUG_OF_TEMPLATE[templateKey]} className={className} />;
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
