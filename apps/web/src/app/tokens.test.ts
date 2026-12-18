import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AA_TEXT, AA_UI, blend, contrastRatio, parseHex } from "../lab/contrast";
import { PREMIUM_TOKENS, TEXT_TOKENS, UI_TOKENS } from "../lab/tokens";
import { describe, expect, it } from "vitest";

/** globals.css must carry exactly the values in docs/design/tokens.json. */

const read = (relative: string) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8");

const css = read("./globals.css").replace(/\r\n/g, "\n");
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
    expect(themed.length).toBe(24);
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
      .replace(/\[data-theme="midnight"\] \{[^}]*\}/, "")
      .replace(/\[data-theme="marble"\] \{[^}]*\}/, "");
    expect(outside).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|oklch\(/);
  });

  it("derived blocks do not override theme palette tokens or reintroduce redundant premium blocks", () => {
    expect(css).not.toContain('[data-design="premium"][data-theme="midnight"]');
    expect(css).not.toContain('[data-design="premium"][data-theme="marble"]');
    const derived = block(":root,\n[data-theme]");
    expect(derived["--ct-control-border"]).toBeUndefined();
    expect(derived["--ct-hairline"]).toBeUndefined();
    expect(derived["--ct-skeleton"]).toBeUndefined();
  });
});

describe.each(["midnight", "marble"] as const)("promoted Variant C %s", (theme) => {
  const palette = PREMIUM_TOKENS[theme];
  const themeVars = block(`[data-theme="${theme}"]`);
  const derivedBase = block(":root,\n[data-theme]");
  const derivedMarble = theme === "marble"
    ? (() => {
        const first = css.indexOf('[data-theme="marble"] {');
        const second = css.indexOf('[data-theme="marble"] {', first + 1);
        const body = css.slice(css.indexOf("{", second) + 1, css.indexOf("}", second));
        const vars: Record<string, string> = {};
        for (const match of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[match[1]!] = match[2]!.trim();
        return vars;
      })()
    : {};
  const merged = { ...derivedBase, ...themeVars, ...derivedMarble };

  it("matches the promoted default set", () => {
    expect(merged["--tint-strength"]).toBe(theme === "marble" ? "8%" : "14%");
    for (const [name, value] of Object.entries(palette)) {
      expect(normalise(merged[`--ct-${name}`] ?? ""), name).toBe(normalise(value));
    }
    expect(palette.ring).toBe(theme === "marble" ? "#365EB5" : "#DDBB76");
    if (theme === "marble") expect(palette.primary).toBe("#0F1626");
  });

  it("meets text and graphic contrast on all three grounds", () => {
    const ratio = (a: string, b: string) => contrastRatio(parseHex(a), parseHex(b));
    for (const ground of ["background", "surface", "raised"] as const) {
      for (const name of [...TEXT_TOKENS, "laurel-cb", "terracotta-cb"] as const) {
        expect(ratio(palette[name], palette[ground]), `${name} on ${ground}`).toBeGreaterThanOrEqual(AA_TEXT);
      }
      for (const name of UI_TOKENS) {
        expect(ratio(palette[name], palette[ground]), `${name} on ${ground}`).toBeGreaterThanOrEqual(AA_UI);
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
