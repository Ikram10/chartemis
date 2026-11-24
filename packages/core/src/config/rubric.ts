/**
 * Five-star audit rubric: the parts that are the same for every model.
 * Star names, rating scale, automatic fails and the A+ modifier are copied from
 * docs/trading/audit_rubric.md §1 (v3.4). The Roman numerals are a display convention from
 * docs/design/design-direction.md §2.2 and §6. The per-model criteria are the §1 table cells,
 * stored as plain text (the doc's bold and code marks removed); a test checks them against the doc.
 *
 * An automatic fail makes the verdict a rule break whatever the stars, and adds its Mistakes tag
 * (Ikram, 24 Nov 2026, Q18; audit_rubric §1). Applied by `reviewVerdict` and `mistakeTagsFor`.
 */

import type { ModelId } from "./rules";

/** The audit rubric version the criteria below are copied from. */
export const RUBRIC_VERSION = "v3.4";

/** The three models' names, as audit_rubric.md §2 writes them ("Model: [SLQ | Traditional SMC | SMC 2.0]"). */
export const MODEL_LABELS: Readonly<Record<ModelId, string>> = { slq: "SLQ", smc: "Traditional SMC", "smc 2.0": "SMC 2.0" };

/** Display order of the models. */
export const MODEL_IDS: readonly ModelId[] = ["slq", "smc", "smc 2.0"];

export type StarNumber = 1 | 2 | 3 | 4 | 5;

export interface RubricStar {
  readonly star: StarNumber;
  readonly numeral: "I" | "II" | "III" | "IV" | "V";
  /** Star title, as in the rubric table's first column. */
  readonly name: string;
}

/** audit_rubric.md §1, rubric table rows ⭐ 1 – ⭐ 5. */
export const RUBRIC_STARS: readonly RubricStar[] = [
  { star: 1, numeral: "I", name: "Context & Window" },
  { star: 2, numeral: "II", name: "Liquidity & DXY" },
  { star: 3, numeral: "III", name: "Trigger & Location" },
  { star: 4, numeral: "IV", name: "Execution & Risk" },
  { star: 5, numeral: "V", name: "Management" },
];

export type RatingVerdict = "a-plus-execution" | "acceptable" | "rule-break";

/** audit_rubric.md §1 "Rating scale": 5/5 = A+ execution · 4/5 = acceptable · 3/5 or below = rule break, review required. */
export const RATING_SCALE: Record<RatingVerdict, string> = {
  "a-plus-execution": "A+ execution",
  acceptable: "Acceptable",
  "rule-break": "Rule break, review required",
};

/** Verdict from the star count alone, per the rating scale. */
export function verdictForStars(passed: number): RatingVerdict {
  if (!Number.isInteger(passed) || passed < 0 || passed > 5) throw new RangeError("passed stars must be 0 to 5");
  if (passed === 5) return "a-plus-execution";
  if (passed === 4) return "acceptable";
  return "rule-break";
}

/**
 * The laurel (Ikram, 23 Nov 2026, Q17, Q79, Q80): a 5/5 review with no automatic fail and no
 * unresolved No stop or Data quality flag. A Mistakes tag does not block it, and the FRVP A+
 * modifier does not earn it.
 */
export function isAPlusExecution(passed: number, automaticFail: boolean, unresolvedDataFlag: boolean): boolean {
  return !automaticFail && !unresolvedDataFlag && verdictForStars(passed) === "a-plus-execution";
}

export type AutomaticFailId = "no-dxy-confirmation" | "dual-sweep" | "wrong-trigger";

/**
 * audit_rubric.md §1 "Automatic fail". A separate flag on the review, never a star
 * (CLAUDE.md non-negotiable 2). `mistakeTag` is the Mistakes tag in §4 the fail adds (Q18).
 */
export interface AutomaticFail {
  readonly id: AutomaticFailId;
  readonly label: string;
  readonly mistakeTag: string;
  /** Models the fail applies to. "SLQ or SMC 2.0 taken after a dual sweep" names its two models. */
  readonly appliesTo: readonly ModelId[];
}

const ALL_MODELS: readonly ModelId[] = MODEL_IDS;

export const AUTOMATIC_FAILS: readonly AutomaticFail[] = [
  { id: "no-dxy-confirmation", label: "No DXY confirmation before entry", mistakeTag: "no dxy confirmation", appliesTo: ALL_MODELS },
  { id: "dual-sweep", label: "SLQ or SMC 2.0 taken after a dual sweep", mistakeTag: "dual sweep violation", appliesTo: ["slq", "smc 2.0"] },
  { id: "wrong-trigger", label: "Trigger doesn't match the logged model", mistakeTag: "wrong trigger", appliesTo: ALL_MODELS },
];

/** Throws when a review flags an automatic fail that does not apply to its model (e.g. dual sweep on Traditional SMC). */
export function validateAutoFail(model: ModelId, id: AutomaticFailId): void {
  const fail = AUTOMATIC_FAILS.find((f) => f.id === id);
  if (!fail || !fail.appliesTo.includes(model)) throw new RangeError(`automatic fail "${id}" does not apply to model "${model}"`);
}

/** The automatic fails that apply to one model. */
export const automaticFailsFor = (model: ModelId): AutomaticFail[] => AUTOMATIC_FAILS.filter((f) => f.appliesTo.includes(model));

/* Text the §1 table repeats across models, kept once. */
const IN_WINDOW = "Inside an execution window. News rules respected.";
const RISK_LIMIT = "≤ 1% risk. Limit order.";
const DXY_CONFIRMED = "DXY confirmed (M15 close) before entry.";
const SMC_TARGET = "≥ 5R to the external swing, no opposing Daily POI or session level before 5R.";
const DISCOUNT_PREMIUM = "Longs in discount, shorts in premium (M15 swing range).";
const MSS_SWING = "body close through the 2-candle M1 swing of the leg that made the current 1m high/low";
const SMC_MANAGEMENT =
  "BE only after an M5 BOS in the trade direction post-entry. 50% at 5R → 25% at the next M15 structural level → 25% at the external swing. Stop trailed behind each new M15 higher low / lower high.";

/** audit_rubric.md §1, one criterion per model and star. SMC 2.0 star V reads "Same as Traditional SMC" in the doc. */
export const RUBRIC_CRITERIA: Readonly<Record<ModelId, Readonly<Record<StarNumber, string>>>> = {
  slq: {
    1: `${IN_WINDOW} M15 alignment not required (mean reversion). Model logged before entry per playbook §4 Step 3.`,
    2: "Exactly one side of the reference range swept (Asia for London, London for NY). Dual sweep = fail. V2: M5 manipulation after the session opens. DXY swept and closed back inside on M15, before entry.",
    3: `M1 MSS (body close through the confirmed 2-candle M1 swing of the leg that made the current 1m high/low — a shift against the 1m leg). Entry at an FVG/OB on M1–M5 created by the MSS displacement leg.`,
    4: `${RISK_LIMIT} SL beyond the swing that launched the MSS. ≥ 2R unobstructed — no opposing session level or Daily POI before 2R.`,
    5: "No breakeven before target. London: profit plan chosen before entry, logged and followed (Option 1 fixed 2R = default, or Option 2: <2R → 2R; 2–4R → full close at opposing Asia; ≥4R → 50% at 4R, runner to BE). NY: fixed 2R. No early exit.",
  },
  smc: {
    1: `${IN_WINDOW} Pro-trend M15 (any phase; confirmed reversal / trending preferred — note a change of character entry, don't fail it). Model logged before entry.`,
    2: `AOI = strong POI or a session sweep on the pullback side (low swept → long, high swept → short). ${DXY_CONFIRMED}`,
    3: `M1 CHoCH from the AOI (body close beyond the protected swing — the lowest/highest wick of the last valid 3-candle stepping pullback behind the last BOS). M1 BOS only after a CHoCH from the AOI. Entry at an FVG/OB on M1–M5 from the CHoCH/BOS leg. ${DISCOUNT_PREMIUM}`,
    4: `${RISK_LIMIT} SL beyond the swing that launched the CHoCH (BOS entry: beyond the higher low / lower high after the CHoCH). ${SMC_TARGET}`,
    5: SMC_MANAGEMENT,
  },
  "smc 2.0": {
    1: `${IN_WINDOW} Pro-trend M15, phase = trending. Model logged before entry.`,
    2: `Not a dual sweep of the reference range (one side swept is allowed). Strong M15 POI. M5 liquidation at the POI against the trade. ${DXY_CONFIRMED}`,
    3: `M1 MSS after the M5 liquidation (${MSS_SWING}). Entry at an FVG/OB on M1–M5 from the MSS leg. ${DISCOUNT_PREMIUM}`,
    4: `${RISK_LIMIT} SL beyond the M5 liquidation extreme. ${SMC_TARGET}`,
    5: SMC_MANAGEMENT,
  },
};

/** audit_rubric.md §1 "DXY direction check": which DXY extreme must be swept for each pair and side (star II). */
export const DXY_DIRECTION_CHECK: readonly { readonly pair: "EUR/USD" | "USD/CAD"; readonly direction: "long" | "short"; readonly dxySweeps: "high" | "low" }[] = [
  { pair: "EUR/USD", direction: "long", dxySweeps: "high" },
  { pair: "EUR/USD", direction: "short", dxySweeps: "low" },
  { pair: "USD/CAD", direction: "long", dxySweeps: "low" },
  { pair: "USD/CAD", direction: "short", dxySweeps: "high" },
];

/** audit_rubric.md §1 "A+ modifier": noted in the review; absence does not cost a star. */
export const A_PLUS_MODIFIER = "Entry OB/FVG overlaps an LVN, VAH or VAL (FRVP)";

/** audit_rubric.md §1 "A+ modifier": the profile anchor per model. */
export const A_PLUS_PROFILE_ANCHOR = { slq: "reference session", smc: "M15 swing range", "smc 2.0": "M15 swing range" } as const;
