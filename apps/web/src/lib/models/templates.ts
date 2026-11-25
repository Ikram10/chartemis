import "server-only";

/**
 * The one app file that reads core `templates/` (CLAUDE.md non-negotiable 1, Q-C): the templates
 * a user can start from, sent to the New model screen, and the payloads `create_model` and
 * `apply_setup` copy into the user's own rows. Nothing else in the app reads a template.
 */
import { MODEL_TEMPLATES, SETUP_TEMPLATES, setupPayload, templatePayload, type ModelTemplate, type ModelTemplateKey, type SetupKey } from "@chartemis/core";
import type { SetupOption } from "@/components/models-next/store";

/** Template rules keep their `src` for the preview's source tooltip. */
export const STARTER_TEMPLATES: readonly ModelTemplate[] = MODEL_TEMPLATES;

export const STARTER_SETUPS: readonly SetupOption[] = SETUP_TEMPLATES.map((s) => ({ key: s.key, label: s.label, description: s.description, models: s.models }));

export const isTemplateKey = (v: unknown): v is ModelTemplateKey => typeof v === "string" && MODEL_TEMPLATES.some((t) => t.key === v);
export const isSetupKey = (v: unknown): v is SetupKey => typeof v === "string" && SETUP_TEMPLATES.some((s) => s.key === v);

/** What `create_model` copies for a template, and `apply_setup` for a setup. */
export const modelPayloadFor = (key: ModelTemplateKey) => templatePayload(key);
export const setupPayloadFor = (key: SetupKey) => setupPayload(key);
