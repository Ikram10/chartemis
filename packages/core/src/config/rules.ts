/**
 * Fixed app values that are not a user's rules.
 *
 * Since 3R-ii-a (Q-C) every trading rule is a user setting (`settings/`), and Ikram's values are
 * the London/NY FX template (`templates/trading.ts`). What stays here is not a setting: the
 * emotion list, and the model and pair keys the fixture screens still use until Phase 4.
 */

export type Sourced<T> = { readonly value: T; readonly src: string };

const s = <T>(value: T, src: string): Sourced<T> => ({ value, src });

/** The fixture month's model keys (lab and fixture screens, until Phase 4). */
export type ModelId = "slq" | "smc" | "smc 2.0";
/** The fixture month's pairs (lab and fixture screens, until Phase 4). */
export type Pair = "EURUSD" | "USDCAD";

export const RULES = {
  /** One emotion tag per trade (master-plan §1 Psychology; list by Ikram, 18 Nov 2026). */
  emotions: s(
    {
      positive: ["Calm", "Focused", "Confident", "Patient"],
      negative: ["Anxious", "Frustrated", "Impatient", "FOMO", "Overconfident", "Fearful", "Tired", "Bored"],
    } as const,
    "master-plan.md §1 Psychology (Ikram, 18 Nov 2026)",
  ),
} as const;

export type Rules = typeof RULES;
export type Emotion = (typeof RULES.emotions.value)[keyof typeof RULES.emotions.value][number];
