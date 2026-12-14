import { instrumentProblems, type InstrumentChecked } from "../settings/problems";
import { pipsBetween, pipValueFor, type CurrencyRates } from "../trade/pip";

/** Close volumes can be below the opening minimum. Check only the supplied increment. */
export function validVolume(volume: number, step?: number): boolean {
  const units = (n: number) => Math.round(n * 1e8);
  const valid = (n: number) => n > 0 && Number.isSafeInteger(units(n)) && Number(n.toFixed(8)) === n;
  return valid(volume) && (step === undefined || (valid(step) && units(volume) % units(step) === 0));
}

export interface ContractExample {
  readonly instrument: InstrumentChecked;
  readonly accountCurrency: string;
  readonly rates?: CurrencyRates;
  readonly direction: "long" | "short";
  readonly entry: number;
  readonly exit: number;
  readonly size: number;
  /** Signed gross cash movement supplied by the trader in account currency. */
  readonly expectedGross: number;
}

/** Standalone onboarding check. Never replace broker P&L or compute saved R here. */
export function checkContractMovement(example: ContractExample) {
  const { instrument, accountCurrency, rates, direction, entry, exit, size, expectedGross } = example;
  const { sizeStep, minSize, pipValue } = instrument;
  if (instrumentProblems([instrument]).length || !pipValue.currency || !/^[A-Z]{3}$/.test(accountCurrency)
    || sizeStep === undefined || minSize === undefined || !validVolume(size, sizeStep) || size < minSize
    || ![entry, exit].every((n) => Number.isFinite(n) && n > 0) || entry === exit || !Number.isFinite(expectedGross)) {
    return { kind: "invalid" } as const;
  }
  // As for a typed closing fill, quote-divided contracts use the exit rate for profit.
  const value = pipValueFor(instrument, accountCurrency, exit, rates);
  if (value === null) return { kind: "missing-conversion" } as const;
  const steps = pipsBetween(entry, exit, instrument) * (direction === "long" ? 1 : -1);
  // Subtracting nearby prices can put an exact half-cent just below the tie.
  // Preserve Math.round's tie direction on both sides of the comparison.
  const centsPerStep = value * size * 100;
  const tolerance = Number.EPSILON * ((entry + exit) / instrument.pipSize + 4 * Math.abs(steps)) * centsPerStep;
  if (tolerance >= 0.5) return { kind: "invalid" } as const;
  const cents = Math.round(steps * centsPerStep + tolerance);
  const expected = Math.round((expectedGross + Math.abs(expectedGross) * Number.EPSILON) * 100);
  if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(expected)) return { kind: "invalid" } as const;
  return { kind: cents === expected ? "match" : "mismatch", gross: cents / 100 } as const;
}
