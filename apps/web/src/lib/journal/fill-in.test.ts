import { MEMO_TEMPLATE } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { compose, emptyValues, filled, parseTemplate, readValues } from "./fill-in";

describe("fill-in templates", () => {
  const lines = parseTemplate(MEMO_TEMPLATE.body);

  it("turns every [hint] into a blank", () => {
    const asia = lines.find((l) => l.parts.some((p) => "text" in p && p.text.includes("Asia range")))!;
    expect(asia.blanks).toBe(3);
    expect(lines.find((l) => l.parts.some((p) => "text" in p && p.text.includes("(same structure)")))!.blanks).toBe(0);
  });

  it("composes an empty form back into the template itself", () => {
    expect(compose(lines, emptyValues(lines))).toBe(MEMO_TEMPLATE.body);
  });

  it("round-trips typed values, and keeps the hint where nothing is typed", () => {
    const v = emptyValues(lines);
    const i = lines.findIndex((l) => l.parts.some((p) => "text" in p && p.text.includes("Invalidation")));
    v[i]![0] = "H1 close above 1.0950";
    const text = compose(lines, v);
    expect(text).toContain("- Invalidation: H1 close above 1.0950");
    expect(text).toContain("- London: [model + scenario + trigger to wait for]");
    expect(readValues(lines, text)).toEqual(v);
    expect(filled(v)).toEqual({ done: 1, total: v.flat().length });
  });

  it("keeps a typed value on one line", () => {
    const v = emptyValues(lines);
    v[0]![0] = "Fri\n20 Nov";
    expect(compose(lines, v).split("\n")[0]).toBe("PRE-MARKET BIAS MEMO — Fri 20 Nov");
  });

  it("reads an empty plan as an empty form, and a free-text plan as text", () => {
    expect(readValues(lines, "")).toEqual(emptyValues(lines));
    expect(readValues(lines, "Bias long, wait for the Asia sweep.")).toBeNull();
  });
});
