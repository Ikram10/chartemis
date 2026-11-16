/** WCAG 2.x contrast maths for the token checks. Pure; no colour values live here. */

export type Rgb = readonly [number, number, number];

export function parseHex(hex: string): Rgb {
  const value = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new RangeError(`Not a 6-digit hex colour: ${hex}`);
  return [0, 2, 4].map((i) => Number.parseInt(value.slice(i, i + 2), 16)) as unknown as Rgb;
}

function channel(value: number): number {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio between two opaque colours, from 1 to 21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** `overlay` painted over `base` at the given opacity (0–1). */
export function blend(base: Rgb, overlay: Rgb, opacity: number): Rgb {
  return base.map((v, i) => v * (1 - opacity) + overlay[i]! * opacity) as unknown as Rgb;
}

export const AA_TEXT = 4.5;
export const AA_UI = 3;
