import tokensJson from "../../../../docs/design/tokens.json";
import { blend, contrastRatio, parseHex, type Rgb } from "./contrast";

/** Typed view of docs/design/tokens.json for the lab page and the contrast test. */

export const PREMIUM_TOKENS = tokensJson.premium;
export const THEME_IDS = ["midnight", "marble"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export interface ColourToken {
  readonly name: string;
  readonly usage: string;
  readonly value: Record<ThemeId, string>;
}

export const COLOUR_TOKENS: readonly ColourToken[] = tokensJson.color.tokens.filter(
  (token): token is typeof token & { value: Record<ThemeId, string> } => typeof token.value === "object",
);

export const VEINING_OPACITY: Record<ThemeId, number> = (() => {
  const token = tokensJson.effect.tokens.find((t) => t.name === "veining-opacity");
  if (!token) throw new Error("tokens.json has no veining-opacity token");
  return { midnight: Number(token.value.midnight), marble: Number(token.value.marble) };
})();

export function colour(name: string, theme: ThemeId): Rgb {
  const token = COLOUR_TOKENS.find((t) => t.name === name);
  if (!token) throw new Error(`Unknown colour token: ${name}`);
  return parseHex(token.value[theme]);
}

/** Tokens used as text or as data marks that carry meaning. Must reach 4.5:1. */
export const TEXT_TOKENS = [
  "foreground",
  "muted",
  "primary",
  "laurel",
  "terracotta",
  "crimson",
  "ochre",
  "moonlight",
] as const;

/** Tokens shown as a tinted chip (token text on a token-tinted fill): rule breaks. */
export const TINTED_TOKENS = ["crimson"] as const;

/**
 * Tokens shown as an ink chip (`chip-warn`: foreground text on a token tint, with a token edge): Mistakes
 * tags, flags and warning badges (Ikram, 7 Dec 2026). The text must reach 4.5:1 and the edge 3:1.
 */
export const INK_CHIP_TOKENS = ["ochre"] as const;

/** Chip tint, as `--tint-strength` in apps/web/src/app/globals.css (14% Midnight, 8% Marble). */
export const TINT_STRENGTH = 0.14;
export const THEME_TINT_STRENGTH: Record<ThemeId, number> = {
  midnight: 0.14,
  marble: 0.08,
};

/** Ornament, controls, skeletons and secondary strokes. Must reach 3:1. */
export const UI_TOKENS = ["bronze", "brass", "ring", "control-border", "skeleton"] as const;

/**
 * Every ground text can sit on, including the worst cases of the page background:
 * the bottom of the gradient, and the background under a marble vein.
 */
export function grounds(theme: ThemeId): Record<string, Rgb> {
  const background = colour("background", theme);
  return {
    background,
    "background (gradient end)": colour("background-gradient-end", theme),
    "background (under veining)": blend(background, colour("bronze", theme), VEINING_OPACITY[theme]),
    surface: colour("surface", theme),
    raised: colour("raised", theme),
  };
}

/** The lowest contrast a token reaches on any ground in a theme. */
export function worstContrast(name: string, theme: ThemeId): { ratio: number; ground: string } {
  let worst = { ratio: Number.POSITIVE_INFINITY, ground: "" };
  for (const [ground, rgb] of Object.entries(grounds(theme))) {
    const ratio = contrastRatio(colour(name, theme), rgb);
    if (ratio < worst.ratio) worst = { ratio, ground };
  }
  return worst;
}
