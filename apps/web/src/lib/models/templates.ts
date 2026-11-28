import "server-only";

/**
 * The one app file that reads core `templates/` (CLAUDE.md non-negotiable 1, Q-C): the templates
 * a user can start from, sent to the New model screen and the settings pages ("Start from London/NY
 * FX"), and the payloads `create_model` and `apply_setup` copy into the user's own rows. Nothing
 * else in the app reads a template.
 */
import {
  INSTRUMENTS_TEMPLATE_LONDON_NY,
  MEMO_TEMPLATE,
  MODEL_TEMPLATES,
  SETUP_TEMPLATES,
  TRADING_TEMPLATE_KEY,
  TRADING_TEMPLATE_LONDON_NY,
  settingsPayload,
  setupPayload,
  templatePayload,
  type ModelTemplate,
  type ModelTemplateKey,
  type SetupKey,
} from "@chartemis/core";
import type { SetupOption } from "@/components/models-next/store";
import type { SettingsTemplate } from "@/components/trading-settings/store";

/** Template rules keep their `src` for the preview's source tooltip. */
export const STARTER_TEMPLATES: readonly ModelTemplate[] = MODEL_TEMPLATES;

export const STARTER_SETUPS: readonly SetupOption[] = SETUP_TEMPLATES.map((s) => ({ key: s.key, label: s.label, description: s.description, models: s.models }));

export const isTemplateKey = (v: unknown): v is ModelTemplateKey => typeof v === "string" && MODEL_TEMPLATES.some((t) => t.key === v);
export const isSetupKey = (v: unknown): v is SetupKey => typeof v === "string" && SETUP_TEMPLATES.some((s) => s.key === v);

/** What `create_model` copies for a template, and `apply_setup` for a setup. */
export const modelPayloadFor = (key: ModelTemplateKey) => templatePayload(key);
export const setupPayloadFor = (key: SetupKey) => setupPayload(key);

/** The trading settings template for the settings pages, without its doc sources (they are the user's values once copied). */
export const STARTER_TRADING: SettingsTemplate = {
  key: TRADING_TEMPLATE_KEY,
  label: "London/NY FX",
  settings: settingsPayload(TRADING_TEMPLATE_LONDON_NY),
  instruments: INSTRUMENTS_TEMPLATE_LONDON_NY.map(({ id, symbol, label, assetClass, pipSize, pipValue }) => ({ id, symbol, label, assetClass, pipSize, pipValue })),
};

/** The day plan's starting template (Today, 4D-i): its name, source and text. */
export const DAY_PLAN_TEMPLATE: { readonly name: string; readonly src: string; readonly body: string } = MEMO_TEMPLATE;
