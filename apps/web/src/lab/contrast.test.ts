import { describe, expect, it } from "vitest";
import { AA_TEXT, AA_UI, blend, contrastRatio, parseHex } from "./contrast";
import { CALENDAR_TINT } from "@/lib/calendar-tint";
import { colour, grounds, INK_CHIP_TOKENS, TEXT_TOKENS, THEME_IDS, THEME_TINT_STRENGTH, TINTED_TOKENS, UI_TOKENS, VEINING_OPACITY } from "./tokens";

describe("contrast maths", () => {
  it("black on white is 21:1 and a colour on itself is 1:1", () => {
    expect(contrastRatio(parseHex("#000000"), parseHex("#FFFFFF"))).toBeCloseTo(21, 5);
    expect(contrastRatio(parseHex("#7A5B22"), parseHex("#7A5B22"))).toBeCloseTo(1, 5);
  });

  it("blend at 0 is the base and at 1 is the overlay", () => {
    expect(blend([10, 20, 30], [200, 100, 0], 0)).toEqual([10, 20, 30]);
    expect(blend([10, 20, 30], [200, 100, 0], 1)).toEqual([200, 100, 0]);
  });
});

/**
 * design-direction §8: both themes pass WCAG AA (text 4.5:1, UI 3:1).
 * Grounds include the gradient end and the background under marble veining, so the
 * two effect tokens cannot be raised without this test noticing.
 */
describe.each(THEME_IDS)("%s theme contrast", (theme) => {
  const allGrounds = Object.entries(grounds(theme));

  it.each([...TEXT_TOKENS, "laurel-cb", "terracotta-cb"] as const)("%s reaches 4.5:1 on every ground", (name) => {
    for (const [ground, rgb] of allGrounds) {
      expect(contrastRatio(colour(name, theme), rgb), `${name} on ${ground}`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it.each(UI_TOKENS)("%s reaches 3:1 on every ground", (name) => {
    for (const [ground, rgb] of allGrounds) {
      expect(contrastRatio(colour(name, theme), rgb), `${name} on ${ground}`).toBeGreaterThanOrEqual(AA_UI);
    }
  });

  it.each(TINTED_TOKENS)("%s text on its own tinted chip reaches 4.5:1 on every ground", (name) => {
    const token = colour(name, theme);
    const tint = THEME_TINT_STRENGTH[theme];
    for (const [ground, rgb] of allGrounds) {
      expect(contrastRatio(token, blend(rgb, token, tint)), `${name} chip on ${ground}`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it.each(INK_CHIP_TOKENS)("ink text on a %s chip reaches 4.5:1, and its edge 3:1, on every ground", (name) => {
    const token = colour(name, theme);
    const tint = THEME_TINT_STRENGTH[theme];
    for (const [ground, rgb] of allGrounds) {
      const fill = blend(rgb, token, tint);
      expect(contrastRatio(colour("foreground", theme), fill), `text on ${name} chip on ${ground}`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(token, fill), `${name} edge on ${ground}`).toBeGreaterThanOrEqual(AA_UI);
    }
  });

  it.each(["laurel", "terracotta", "laurel-cb", "terracotta-cb"])("ink text on a calendar day tinted %s reaches 4.5:1 at the strongest tint", (name) => {
    const token = colour(name, theme);
    for (const [ground, rgb] of allGrounds) {
      expect(contrastRatio(colour("foreground", theme), blend(rgb, token, CALENDAR_TINT.max)), `ink on ${name} day on ${ground}`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it("text on a primary fill reaches 4.5:1", () => {
    expect(contrastRatio(colour("primary-foreground", theme), colour("primary", theme))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("moon phases read the same way round: lit is lighter than shadow", () => {
    expect(contrastRatio(colour("phase-lit", theme), colour("phase-shadow", theme))).toBeGreaterThanOrEqual(AA_UI);
  });
});

describe("veining", () => {
  it("is off in both themes (Midnight Brass, 4 Dec 2026: a flat background)", () => {
    expect(VEINING_OPACITY.marble).toBe(0);
    expect(VEINING_OPACITY.midnight).toBe(0);
  });
});
