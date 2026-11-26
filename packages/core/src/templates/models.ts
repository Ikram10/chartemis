/**
 * Ikram's three models as templates (Phase 3R, Q-F): a user creates a model from one, and later
 * changes to the docs never reach models already created. Built from docs/trading/audit_rubric.md
 * §1 (v3.6): each star becomes a graded section, and each criterion a one-line rule.
 *
 * Never invent a rule (CLAUDE.md non-negotiable 1): every rule's text is a verbatim clause of its
 * source (`quote`, checked by templates.test.ts against the doc), except the few marked `reworded`,
 * which restate a source line as a condition to tick and keep that line in `quote`. Ikram approves
 * the wording at the 3R-i-b checkpoint. Template-only: app code outside `lab/` and the template
 * path must not read these (Q-C).
 */
import { MIN_R_TEMPLATE } from "./trading";
import type { AppliesTo, ModelRule, ModelRuleGroup, RuleKind, TradingModel } from "../models/types";
import { tagId } from "./tags";

export type ModelTemplateKey = "slq" | "smc" | "smc-2-0";
export const MODEL_TEMPLATE_KEYS: readonly ModelTemplateKey[] = ["slq", "smc", "smc-2-0"];

export interface TemplateRule extends ModelRule {
  /** Where the rule comes from, e.g. "audit_rubric.md §1 ⭐2 SLQ". */
  readonly src: string;
  /** The source text the rule restates, when it is not the rule's own text and detail. */
  readonly quote?: string;
  /** The text restates `quote` rather than copying it; listed for Ikram's approval. */
  readonly reworded?: true;
}
export interface TemplateGroup extends ModelRuleGroup {
  readonly rules: readonly TemplateRule[];
}
export interface ModelTemplate extends TradingModel {
  readonly key: ModelTemplateKey;
  readonly src: string;
  readonly groups: readonly TemplateGroup[];
}

const RUBRIC = "audit_rubric.md §1";
const COLUMN: Readonly<Record<ModelTemplateKey, string>> = { slq: "SLQ", smc: "Traditional SMC", "smc-2-0": "SMC 2.0" };

interface RuleSpec {
  readonly key: string;
  readonly text: string;
  readonly detail?: string;
  readonly kind?: RuleKind;
  readonly appliesTo?: AppliesTo;
  readonly mistakeTag?: string;
  readonly src?: string;
  readonly quote?: string;
  readonly reworded?: true;
}

function rules(model: ModelTemplateKey, star: number, specs: readonly RuleSpec[]): TemplateRule[] {
  return specs.map((s) => ({
    id: `${model}.s${star}.${s.key}`,
    text: s.text,
    ...(s.detail ? { detail: s.detail } : {}),
    kind: s.kind ?? "check",
    appliesTo: s.appliesTo ?? "always",
    mistakeTagId: s.mistakeTag ? tagId("mistakes", s.mistakeTag) : null,
    archived: false,
    src: s.src ?? `${RUBRIC} ⭐${star} ${COLUMN[model]}`,
    ...(s.quote ? { quote: s.quote } : {}),
    ...(s.reworded ? { reworded: true as const } : {}),
  }));
}

const STAR_TITLES = ["Context & Window", "Liquidity & DXY", "Trigger & Location", "Execution & Risk", "Management"] as const;

function section(model: ModelTemplateKey, star: number, specs: readonly RuleSpec[]): TemplateGroup {
  return { id: `${model}.s${star}`, title: STAR_TITLES[star - 1]!, graded: true, archived: false, rules: rules(model, star, specs) };
}

/** Shared lines of §1 that sit outside the table. */
const DXY_DIRECTION: RuleSpec = {
  key: "dxy-direction",
  kind: "info",
  text: "DXY direction check: EUR/USD long → DXY sweeps a high · EUR/USD short → DXY sweeps a low · USD/CAD long → DXY sweeps a low · USD/CAD short → DXY sweeps a high.",
  src: `${RUBRIC} DXY direction check`,
};
const WRONG_TRIGGER: RuleSpec = {
  key: "trigger-matches-model",
  kind: "hard",
  text: "Trigger matches the logged model.",
  mistakeTag: "wrong trigger",
  src: `${RUBRIC} Automatic fail`,
  quote: "trigger doesn't match the logged model",
  reworded: true,
};
const aPlus = (anchor: string): RuleSpec => ({
  key: "a-plus",
  kind: "info",
  text: `A+ modifier: entry OB/FVG overlaps an LVN, VAH or VAL. Profile anchor: ${anchor}. Noted in the review; absence does not cost a star.`,
  src: `${RUBRIC} A+ modifier`,
  quote: "entry OB/FVG overlaps an LVN, VAH or VAL",
  reworded: true,
});
const notes = (model: ModelTemplateKey, anchor: string): TemplateGroup => ({
  id: `${model}.notes`,
  title: "Notes",
  graded: false,
  archived: false,
  rules: rules(model, 0, [aPlus(anchor)]),
});

/** Traditional SMC's star 5; SMC 2.0's star 5 is "Same as Traditional SMC." */
const SMC_MANAGEMENT: readonly RuleSpec[] = [
  { key: "be-after-m5-bos", text: "BE only after an M5 BOS in the trade direction post-entry." },
  { key: "partials", text: "50% at 5R → 25% at the next M15 structural level → 25% at the external swing." },
  { key: "trail", text: "Stop trailed behind each new M15 higher low / lower high." },
];

const COMMON_WINDOW: readonly RuleSpec[] = [
  { key: "window", text: "Inside an execution window." },
  { key: "news", text: "News rules respected." },
];

const PASS_MARK = 0.8; // audit_rubric "Rating scale": 4/5 = acceptable, 3/5 or below = rule break.

export const MODEL_TEMPLATES: readonly ModelTemplate[] = [
  {
    key: "slq",
    id: "slq",
    name: "SLQ",
    description: "Session Liquidity model",
    passMark: PASS_MARK,
    minR: MIN_R_TEMPLATE.slq,
    archived: false,
    src: `${RUBRIC} (v3.6), SLQ column; minimum reward ${MIN_R_TEMPLATE.src}`,
    groups: [
      section("slq", 1, [
        ...COMMON_WINDOW,
        { key: "m15-not-required", kind: "info", text: "M15 alignment not required (mean reversion)." },
        { key: "model-logged", text: "Model logged before entry per playbook §4 Step 3." },
      ]),
      section("slq", 2, [
        { key: "one-side-swept", text: "Exactly one side of the reference range swept (Asia for London, London for NY)." },
        {
          key: "no-dual-sweep",
          kind: "hard",
          text: "Not a dual sweep of the reference range.",
          mistakeTag: "dual sweep violation",
          quote: "Dual sweep = fail.",
          reworded: true,
        },
        { key: "v2-m5-manipulation", text: "V2: M5 manipulation after the session opens." },
        { key: "dxy-confirmed", kind: "hard", text: "DXY swept and closed back inside on M15, before entry.", mistakeTag: "no dxy confirmation" },
        DXY_DIRECTION,
      ]),
      section("slq", 3, [
        { key: "m1-mss", text: "M1 MSS (body close through the confirmed 2-candle M1 swing of the leg that made the current 1m high/low — a shift against the 1m leg)." },
        { key: "entry-fvg-ob", text: "Entry at an FVG/OB on M1–M5 created by the MSS displacement leg." },
        WRONG_TRIGGER,
      ]),
      section("slq", 4, [
        { key: "risk", text: "≤ 1% risk." },
        { key: "limit-order", text: "Limit order." },
        { key: "sl", text: "SL beyond the swing that launched the MSS." },
        { key: "unobstructed-2r", text: "≥ 2R unobstructed — no opposing session level or Daily POI before 2R." },
      ]),
      section("slq", 5, [
        { key: "no-be-before-target", text: "No breakeven before target." },
        {
          key: "london-profit-plan",
          text: "London: profit plan chosen before entry, logged and followed",
          detail: "(Option 1 fixed 2R = default, or Option 2: <2R → 2R; 2–4R → full close at opposing Asia; ≥4R → 50% at 4R, runner to BE).",
        },
        { key: "ny-fixed-2r", text: "NY: fixed 2R." },
        { key: "no-early-exit", text: "No early exit." },
      ]),
      notes("slq", "reference session"),
    ],
  },
  {
    key: "smc",
    id: "smc",
    name: "Traditional SMC",
    description: "Traditional SMC model",
    passMark: PASS_MARK,
    minR: MIN_R_TEMPLATE.smc,
    archived: false,
    src: `${RUBRIC} (v3.6), Traditional SMC column; minimum reward ${MIN_R_TEMPLATE.src}`,
    groups: [
      section("smc", 1, [
        ...COMMON_WINDOW,
        { key: "pro-trend-m15", text: "Pro-trend M15 (any phase; confirmed reversal / trending preferred — note a change of character entry, don't fail it)." },
        { key: "model-logged", text: "Model logged before entry." },
      ]),
      section("smc", 2, [
        { key: "aoi", text: "AOI = strong POI or a session sweep on the pullback side (low swept → long, high swept → short)." },
        { key: "dxy-confirmed", kind: "hard", text: "DXY confirmed (M15 close) before entry.", mistakeTag: "no dxy confirmation" },
        DXY_DIRECTION,
      ]),
      section("smc", 3, [
        {
          key: "m1-choch",
          text: "M1 CHoCH from the AOI (body close beyond the protected swing — the lowest/highest wick of the last valid 3-candle stepping pullback behind the last BOS).",
        },
        { key: "bos-after-choch", text: "M1 BOS only after a CHoCH from the AOI." },
        { key: "entry-fvg-ob", text: "Entry at an FVG/OB on M1–M5 from the CHoCH/BOS leg." },
        { key: "premium-discount", text: "Longs in discount, shorts in premium (M15 swing range)." },
        WRONG_TRIGGER,
      ]),
      section("smc", 4, [
        { key: "risk", text: "≤ 1% risk." },
        { key: "limit-order", text: "Limit order." },
        { key: "sl", text: "SL beyond the swing that launched the CHoCH (BOS entry: beyond the higher low / lower high after the CHoCH)." },
        { key: "five-r", text: "≥ 5R to the external swing, no opposing Daily POI or session level before 5R." },
      ]),
      section("smc", 5, SMC_MANAGEMENT),
      notes("smc", "M15 swing range"),
    ],
  },
  {
    key: "smc-2-0",
    id: "smc-2-0",
    name: "SMC 2.0",
    description: "SMC 2.0 model",
    passMark: PASS_MARK,
    minR: MIN_R_TEMPLATE["smc-2-0"],
    archived: false,
    src: `${RUBRIC} (v3.6), SMC 2.0 column; minimum reward ${MIN_R_TEMPLATE.src}`,
    groups: [
      section("smc-2-0", 1, [
        ...COMMON_WINDOW,
        { key: "pro-trend-trending", text: "Pro-trend M15, phase = trending." },
        { key: "model-logged", text: "Model logged before entry." },
      ]),
      section("smc-2-0", 2, [
        {
          key: "no-dual-sweep",
          kind: "hard",
          text: "Not a dual sweep of the reference range (one side swept is allowed).",
          mistakeTag: "dual sweep violation",
        },
        { key: "strong-poi", text: "Strong M15 POI." },
        { key: "m5-liquidation", text: "M5 liquidation at the POI against the trade." },
        { key: "dxy-confirmed", kind: "hard", text: "DXY confirmed (M15 close) before entry.", mistakeTag: "no dxy confirmation" },
        DXY_DIRECTION,
      ]),
      section("smc-2-0", 3, [
        { key: "m1-mss", text: "M1 MSS after the M5 liquidation (body close through the 2-candle M1 swing of the leg that made the current 1m high/low)." },
        { key: "entry-fvg-ob", text: "Entry at an FVG/OB on M1–M5 from the MSS leg." },
        { key: "premium-discount", text: "Longs in discount, shorts in premium (M15 swing range)." },
        WRONG_TRIGGER,
      ]),
      section("smc-2-0", 4, [
        { key: "risk", text: "≤ 1% risk." },
        { key: "limit-order", text: "Limit order." },
        { key: "sl", text: "SL beyond the M5 liquidation extreme." },
        { key: "five-r", text: "≥ 5R to the external swing, no opposing Daily POI or session level before 5R." },
      ]),
      section(
        "smc-2-0",
        5,
        SMC_MANAGEMENT.map((r) => ({ ...r, src: `${RUBRIC} ⭐5 SMC 2.0 ("Same as Traditional SMC.")` })),
      ),
      notes("smc-2-0", "M15 swing range"),
    ],
  },
];

export function modelTemplate(key: ModelTemplateKey): ModelTemplate {
  return MODEL_TEMPLATES.find((t) => t.key === key)!;
}
