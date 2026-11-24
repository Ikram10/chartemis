import type { ModelId } from "@chartemis/core";

/**
 * The URL slugs of the three models (Phase 3B), shared by the lab and the real pages. The model ids
 * are the database's `strategies.model` values (migration 0012).
 */
export type ModelSlug = "slq" | "traditional-smc" | "smc-2-0";
export const MODEL_SLUGS: readonly ModelSlug[] = ["slq", "traditional-smc", "smc-2-0"];

const MODEL_OF: Readonly<Record<ModelSlug, ModelId>> = { slq: "slq", "traditional-smc": "smc", "smc-2-0": "smc 2.0" };

export const modelOfSlug = (slug: ModelSlug): ModelId => MODEL_OF[slug];
export const slugOfModelId = (model: ModelId): ModelSlug => MODEL_SLUGS.find((s) => MODEL_OF[s] === model)!;
export const isModelSlug = (value: string): value is ModelSlug => (MODEL_SLUGS as readonly string[]).includes(value);

/** Detail tabs that have their own path segment; Overview is the bare model path. */
export const MODEL_TAB_SEGMENTS = ["rules", "taxonomy", "trades", "missed", "notes", "versions"] as const;
export type ModelTabSegment = (typeof MODEL_TAB_SEGMENTS)[number];
export const isModelTab = (value: string): value is ModelTabSegment => (MODEL_TAB_SEGMENTS as readonly string[]).includes(value);
