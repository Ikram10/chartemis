import type { SizeUnit, StepName } from "@chartemis/core";

/**
 * The price step a page's figures are counted in (V1.2 P2-a). Pips, ticks and points are never added
 * together: with trades in more than one step the pips view is off (as money is with mixed
 * currencies, Q93), and the page says which steps it would mix.
 */
export interface PageSteps {
  /** The one step every trade shares ("tick"); null when they mix (or "pip" with no trades). */
  readonly step: StepName | null;
  /** The steps in use, sorted, when there is more than one: for the reason shown. */
  readonly mixed: readonly StepName[];
  /** The one size unit every trade shares ("contract"); null when they mix, so no size is added or averaged across them. */
  readonly sizeUnit?: SizeUnit | null;
  readonly mixedUnits?: readonly SizeUnit[];
}

export const PIP_STEPS: PageSteps = { step: "pip", mixed: [], sizeUnit: "lot", mixedUnits: [] };

const ORDER: readonly StepName[] = ["pip", "tick", "point"];

/** The page's step from its trades' own steps (a trade with none is counted in pips). */
export function pageSteps(trades: readonly { readonly stepName?: StepName | null; readonly sizeUnit?: SizeUnit | null }[]): PageSteps {
  const seen = new Set(trades.map((t) => t.stepName ?? "pip"));
  const units = [...new Set(trades.map((t) => t.sizeUnit ?? "lot"))].sort();
  const size = units.length <= 1 ? { sizeUnit: units[0] ?? "lot", mixedUnits: [] } : { sizeUnit: null, mixedUnits: units };
  if (seen.size <= 1) return { step: seen.size ? [...seen][0]! : "pip", mixed: [], ...size };
  return { step: null, mixed: ORDER.filter((s) => seen.has(s)), ...size };
}

/** Why sizes aren't added or averaged, in plain words. */
export const mixedUnitsReason = (s: PageSteps) => `your trades use ${listWords((s.mixedUnits ?? []).map((u) => `${u}s`))}, which aren't added together`;

/** "pips", "ticks", "points". */
export const stepsWord = (step: StepName) => `${step}s`;

/** "pips and points", "pips, ticks and points". */
export function listWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** Why the pips view is off, in plain words. */
export const mixedStepsReason = (s: PageSteps) => `your trades use ${listWords(s.mixed.map(stepsWord))}, which aren't added together`;

/** The size units in use, sorted, for a reason ("lots and contracts"). */
export function unitWords(units: readonly (SizeUnit | null | undefined)[]): string {
  const seen = [...new Set(units.map((u) => u ?? "lot"))].sort();
  return listWords(seen.map((u) => `${u}s`));
}
