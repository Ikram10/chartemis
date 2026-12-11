/**
 * Templates as the payload of the database's `create_model` and `apply_setup` (Phase 3R-i-c).
 * A model from a template brings the tag categories and tags that apply to it. Each keeps the
 * template's key, so a second model from another template reuses the same tag (scope widened to
 * the new model) and a rule's Mistakes tag is found by key. Template-only: app code reads this
 * through `apps/web/src/lib/models/templates.ts` alone.
 */
import type { AppliesTo, RuleKind } from "../models/types";
import type { TagCategoryKind } from "../models/tags";
import { MODEL_TEMPLATES, modelTemplate, type ModelTemplateKey } from "./models";
import { TAG_LIBRARY_TEMPLATE } from "./tags";
import {
  INSTRUMENTS_TEMPLATE_LONDON_NY,
  INSTRUMENTS_TEMPLATE_US_INDICES,
  TRADING_TEMPLATE_KEY,
  TRADING_TEMPLATE_LONDON_NY,
  TRADING_TEMPLATE_US_INDICES,
  TRADING_TEMPLATE_US_INDICES_KEY,
} from "./trading";
import { instrumentPayload, settingsPayload, type InstrumentPayload, type SettingsPayload } from "../settings/payload";

export interface PayloadTag {
  readonly key: string;
  readonly value: string;
  readonly description: string | null;
  readonly aliases: readonly string[];
  /** Applies to listed models only: the new model joins its scope. False = every model. */
  readonly scoped: boolean;
  readonly noModel: boolean;
}

export interface PayloadCategory {
  readonly key: string;
  readonly label: string;
  readonly description: string | null;
  readonly kind: TagCategoryKind;
  readonly pickOne: boolean;
  readonly required: boolean;
  readonly scoped: boolean;
  readonly noModel: boolean;
  readonly tags: readonly PayloadTag[];
}

export interface PayloadRule {
  readonly key: string;
  readonly text: string;
  readonly detail: string | null;
  readonly kind: RuleKind;
  readonly appliesTo: AppliesTo;
  /** The Mistakes tag's template key, or null. */
  readonly mistakeTag: string | null;
}

export interface TemplatePayload {
  readonly templateKey: ModelTemplateKey;
  readonly name: string;
  readonly description: string;
  readonly passMark: number | null;
  readonly minR: number | null;
  readonly groups: readonly {
    readonly key: string;
    readonly title: string;
    readonly graded: boolean;
    readonly rules: readonly PayloadRule[];
  }[];
  readonly categories: readonly PayloadCategory[];
}

const appliesTo = (scope: { readonly models: readonly string[] }, key: string) => scope.models.length === 0 || scope.models.includes(key);

export function templatePayload(key: ModelTemplateKey): TemplatePayload {
  const t = modelTemplate(key);
  return {
    templateKey: key,
    name: t.name,
    description: t.description,
    passMark: t.passMark,
    minR: t.minR,
    groups: t.groups
      .filter((g) => !g.archived)
      .map((g) => ({
        key: g.id,
        title: g.title,
        graded: g.graded,
        rules: g.rules
          .filter((r) => !r.archived)
          .map((r) => ({ key: r.id, text: r.text, detail: r.detail ?? null, kind: r.kind, appliesTo: r.appliesTo, mistakeTag: r.mistakeTagId })),
      })),
    categories: TAG_LIBRARY_TEMPLATE.filter((c) => !c.archived && appliesTo(c, key)).map((c) => ({
      key: c.id,
      label: c.label,
      description: c.description ?? null,
      kind: c.kind,
      pickOne: c.pickOne,
      required: c.required,
      scoped: c.models.length > 0,
      noModel: c.noModel,
      tags: c.tags
        .filter((tag) => !tag.archived && appliesTo(tag, key))
        .map((tag) => ({
          key: tag.id,
          value: tag.value,
          description: tag.description ?? null,
          aliases: tag.aliases ?? [],
          scoped: tag.models.length > 0,
          noModel: tag.noModel,
        })),
    })),
  };
}

export type SetupKey = "london-ny-fx" | "us-indices-futures";

export interface SetupTemplate {
  readonly key: SetupKey;
  readonly label: string;
  readonly description: string;
  readonly models: readonly ModelTemplateKey[];
}

/** Ready-made setups (3R-i-c; P1-7 / Challenge C7 commercial presets). */
export const SETUP_TEMPLATES: readonly SetupTemplate[] = [
  {
    key: "london-ny-fx",
    label: "London/NY FX setup",
    description:
      "Adds SLQ, Traditional SMC and SMC 2.0 with their tags, plus risk rules, sessions and execution windows on UK time (anchored to New York), news rules, and EUR/USD and USD/CAD. If you have already saved risk, session or news settings, they are kept; an instrument you already have is not added twice.",
    models: MODEL_TEMPLATES.map((m) => m.key),
  },
  {
    key: "us-indices-futures",
    label: "US Indices / Futures setup",
    description:
      "Sets up New York RTH sessions and windows, MES/MNQ/ES/NQ futures with CME tick specs, US macro news windows, and a 1% risk / −2% daily stop starter. Bring your own model rules.",
    models: [],
  },
];

export interface SetupPayload {
  readonly key: SetupKey;
  readonly models: readonly TemplatePayload[];
  /** Applied only while the user has no settings saved; instruments only for symbols they lack (0016). */
  readonly trading: { readonly templateKey: string; readonly settings: SettingsPayload; readonly instruments: readonly InstrumentPayload[] };
}

export function setupPayload(key: SetupKey): SetupPayload {
  const setup = SETUP_TEMPLATES.find((s) => s.key === key);
  if (!setup) throw new RangeError(`No setup ${key}`);
  const trading =
    key === "us-indices-futures"
      ? {
          templateKey: TRADING_TEMPLATE_US_INDICES_KEY,
          settings: settingsPayload(TRADING_TEMPLATE_US_INDICES),
          instruments: INSTRUMENTS_TEMPLATE_US_INDICES.map(instrumentPayload),
        }
      : {
          templateKey: TRADING_TEMPLATE_KEY,
          settings: settingsPayload(TRADING_TEMPLATE_LONDON_NY),
          instruments: INSTRUMENTS_TEMPLATE_LONDON_NY.map(instrumentPayload),
        };
  return {
    key,
    models: setup.models.map(templatePayload),
    trading,
  };
}
