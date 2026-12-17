import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AA_TEXT, AA_UI, contrastRatio, parseHex } from "../contrast";

// Read the shipped preview declarations, so a palette edit exercises the same checks.
const css = readFileSync(import.meta.dirname + "/preview.css", "utf8");
const rules = Array.from(css.matchAll(/([^{}]+)\{([^{}]*--ct-background\s*:[^{}]+)\}/g));

for (const theme of ["midnight", "marble"]) {
  for (const variant of ["b", "c"]) {
    describe(`${variant} ${theme}`, () => {
      const palette = Object.fromEntries(rules
        .filter(([, selector]) => (theme === "marble" || !selector!.includes("marble")) &&
          (variant === "c" || !selector!.includes("premium=c")))
        .flatMap(([, , body]) => Array.from(body!.matchAll(/--ct-([\w-]+):\s*(#[a-f0-9]{6})/gi), ([, key, hex]) => [key, parseHex(hex!)])));
      if (theme === "marble") {
        it("uses moonlight for the focus ring", () => {
          expect(palette.ring).toEqual(palette.moonlight);
        });
      }
      for (const ground of ["background", "surface", "raised"]) {
        it(`keeps text and essential graphics legible on ${ground}`, () => {
          for (const ink of ["foreground", "muted", "laurel", "terracotta", "moonlight", "ring", "brass"]) {
            expect(contrastRatio(palette[ink], palette[ground]), ink)
              .toBeGreaterThanOrEqual(["brass", "ring"].includes(ink) ? AA_UI : AA_TEXT);
          }
        });
      }
      it("keeps primary labels readable", () => {
        const ink = palette["primary-foreground"] ?? parseHex(theme === "marble" ? "#FFFFFF" : "#0A0E19");
        expect(contrastRatio(ink, palette.primary)).toBeGreaterThanOrEqual(AA_TEXT);
        if (variant === "c" && theme === "marble") expect(contrastRatio(ink, palette.brass)).toBeGreaterThanOrEqual(AA_TEXT);
      });
    });
  }
}
