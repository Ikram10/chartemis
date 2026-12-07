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
}

export const PIP_STEPS: PageSteps = { step: "pip", mixed: [] };

const ORDER: readonly StepName[] = ["pip", "tick", "point"];

/** The page's step from its trades' own steps (a trade with none is counted in pips). */
export function pageSteps(trades: readonly { readonly stepName?: StepName | null }[]): PageSteps {
  const seen = new Set(trades.map((t) => t.stepName ?? "pip"));
  if (seen.size <= 1) return { step: seen.size ? [...seen][0]! : "pip", mixed: [] };
  return { step: null, mixed: ORDER.filter((s) => seen.has(s)) };
}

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
