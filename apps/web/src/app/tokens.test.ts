import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AA_TEXT, AA_UI, blend, contrastRatio, parseHex } from "../lab/contrast";
import { PREMIUM_TOKENS, TEXT_TOKENS, UI_TOKENS } from "../lab/tokens";
import { describe, expect, it } from "vitest";

/** globals.css must carry exactly the values in docs/design/tokens.json. */

const read = (relative: string) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8");

const css = read("./globals.css");
const tokens = JSON.parse(read("../../../../docs/design/tokens.json")) as {
  color: { tokens: { name: string; value: string | Record<string, string> }[] };
  effect: { tokens: { name: string; value: Record<string, string> }[] };
  radius: { tokens: { name: string; value: string }[] };
  shadow: { tokens: { name: string; value: Record<string, string> }[] };
};

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No ${selector} block in globals.css`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const vars: Record<string, string> = {};
  for (const match of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[match[1]!] = match[2]!.trim();
  return vars;
}

const normalise = (value: string) => value.replace(/\s+/g, "").toLowerCase();

describe.each(["midnight", "marble"] as const)("%s theme", (theme) => {
  const vars = block(`[data-theme="${theme}"]`);

  it("has every colour token with the tokens.json value", () => {
    const themed = tokens.color.tokens.filter((t) => typeof t.value === "object");
    expect(themed.length).toBe(21);
    for (const token of themed) {
      const expected = (token.value as Record<string, string>)[theme]!;
      expect(vars[`--ct-${token.name}`], token.name).toBeDefined();
      expect(normalise(vars[`--ct-${token.name}`]!), token.name).toBe(normalise(expected));
    }
  });

  it("has every shadow token with the tokens.json value", () => {
    for (const token of tokens.shadow.tokens) {
      const name = `--ct-${token.name}`;
      expect(normalise(vars[name] ?? ""), token.name).toBe(normalise(token.value[theme]!));
    }
  });

  it("has every effect token with the tokens.json value", () => {
    for (const token of tokens.effect.tokens) {
      expect(vars[`--ct-${token.name}`], token.name).toBe(token.value[theme]);
    }
  });

  it("defines no colour that is missing from tokens.json", () => {
    const known = new Set([
      ...tokens.color.tokens.map((t) => `--ct-${t.name}`),
      ...tokens.shadow.tokens.map((t) => `--ct-${t.name}`),
      ...tokens.effect.tokens.map((t) => `--ct-${t.name}`),
    ]);
    for (const name of Object.keys(vars)) expect(known.has(name), name).toBe(true);
  });
});

describe("radius", () => {
  it("matches tokens.json", () => {
    const vars = block(":root");
    for (const token of tokens.radius.tokens) {
      expect(vars[`--ct-${token.name}`], token.name).toBe(token.value);
    }
  });
});

describe("raw colours", () => {
  it("appear only inside palette blocks", () => {
    // Only the first block of each theme holds token values; later blocks are derived.
    const outside = css
      .replace(/\[data-design="premium"\]\[data-theme="(?:midnight|marble)"\] \{[^}]*\}/g, "")
      .replace(/\[data-theme="midnight"\] \{[^}]*\}/, "")
      .replace(/\[data-theme="marble"\] \{[^}]*\}/, "");
    expect(outside).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|oklch\(/);
  });
});

describe.each(["midnight", "marble"] as const)("premium %s", (theme) => {
  const palette = PREMIUM_TOKENS[theme];
  const vars = block(`[data-design="premium"][data-theme="${theme}"]`);

  it("matches the complete premium set", () => {
    const { "--tint-strength": tint, ...colours } = vars;
    expect(tint).toBe(theme === "marble" ? "8%" : undefined);
    expect(colours).toEqual(Object.fromEntries(
      Object.entries(palette).map(([name, value]) => [`--ct-${name}`, value]),
    ));
    expect(palette.ring).toBe(theme === "marble" ? "var(--ct-moonlight)" : "var(--ct-primary)");
    if (theme === "marble") expect(palette.primary).toBe("#0F1626");
  });

  it("meets text and graphic contrast on all three grounds", () => {
    const ratio = (a: string, b: string) => contrastRatio(parseHex(a), parseHex(b));
    const ring = theme === "marble" ? palette.moonlight : palette.primary;
    for (const ground of ["background", "surface", "raised"] as const) {
      for (const name of [...TEXT_TOKENS, "laurel-cb", "terracotta-cb"] as const) {
        expect(ratio(palette[name], palette[ground]), `${name} on ${ground}`).toBeGreaterThanOrEqual(AA_TEXT);
      }
      for (const name of [...UI_TOKENS, "control-border", "skeleton"] as const) {
        const colour = name === "ring" ? ring : palette[name];
        expect(ratio(colour, palette[ground]), `${name} on ${ground}`).toBeGreaterThanOrEqual(AA_UI);
      }
    }
    for (const name of ["laurel", "terracotta", "laurel-cb", "terracotta-cb", "crimson"] as const) {
      const ink = parseHex(palette[name]);
      const tinted = blend(parseHex(palette.surface), ink, theme === "marble" ? 0.08 : 0.14);
      expect(contrastRatio(ink, tinted), name).toBeGreaterThanOrEqual(AA_TEXT);
    }
    expect(ratio(palette["primary-foreground"], palette.primary)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});
