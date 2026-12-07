/**
 * An instrument's own words for its size and price steps (V1.2 P0-2, Ikram 6 Dec 2026: "single-trade
 * screens use the instrument's words; screens that mix instruments say "size" and "pips / points"").
 */

import { instrumentSpec, type Instrument } from "../settings/types";
import { decimalsOf } from "./costs";

export interface InstrumentWords {
  /** "lot", "contract", "share", "coin", "unit". */
  readonly unit: string;
  readonly units: string;
  /** "pip", "tick", "point". */
  readonly step: string;
  readonly steps: string;
  /** A size in the instrument's words, to its size step: "0.25 lots", "1 contract", "333 shares". */
  readonly size: (n: number) => string;
  /** A size as a bare number, to its size step ("0.25", "2"). */
  readonly sizeNumber: (n: number) => string;
}

type Spec = Pick<Instrument, "unit" | "stepName" | "sizeStep" | "minSize" | "costs">;

export function instrumentWords(i: Spec): InstrumentWords {
  const spec = instrumentSpec(i);
  const unit = spec.unit;
  const step = spec.stepName;
  const d = Math.max(decimalsOf(spec.sizeStep), 0);
  const sizeNumber = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: Math.max(d, 2) });
  return {
    unit,
    units: `${unit}s`,
    step,
    steps: `${step}s`,
    sizeNumber,
    size: (n) => `${sizeNumber(n)} ${n === 1 ? unit : `${unit}s`}`,
  };
}

/**
 * Words for a screen that mixes instruments: their shared words when they all agree, else "size" and
 * "pips / points" (and such a screen never adds sizes or steps across different units).
 */
export function mixedWords(instruments: readonly Spec[]): { readonly size: string; readonly steps: string; readonly sameUnit: boolean; readonly sameStep: boolean } {
  const specs = instruments.map(instrumentSpec);
  const units = new Set(specs.map((s) => s.unit));
  const steps = new Set(specs.map((s) => s.stepName));
  const sameUnit = units.size <= 1;
  const sameStep = steps.size <= 1;
  const unit = specs[0]?.unit ?? "lot";
  const step = specs[0]?.stepName ?? "pip";
  return {
    size: sameUnit ? `${unit[0]!.toUpperCase()}${unit.slice(1)}s` : "Size",
    steps: sameStep ? `${step[0]!.toUpperCase()}${step.slice(1)}s` : "Pips / points",
    sameUnit,
    sameStep,
  };
}
