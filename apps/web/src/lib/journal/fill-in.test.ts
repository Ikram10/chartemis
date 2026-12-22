import { MEMO_TEMPLATE } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { compose, emptyValues, filled, lineFields, parseTemplate, readValues } from "./fill-in";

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

describe("lineFields (one row of the form: its label, then each field with the words before it)", () => {
  const row = (line: string) => lineFields(parseTemplate(line)[0]!);
  it("a label and one field", () => expect(row("- FRVP: [levels]")).toEqual({ label: "FRVP", fields: [{ before: "", hint: "levels" }], after: "" }));
  it("words between fields stay with the field after them", () =>
    expect(row("- Asia range: [H] / [L] → swept: [none / high]")).toEqual({ label: "Asia range", fields: [{ before: "", hint: "H" }, { before: "/", hint: "L" }, { before: "→ swept:", hint: "none / high" }], after: "" }));
  it("words after the last field are kept", () => expect(row("- Needed: [X] — M15 close back inside")).toEqual({ label: "Needed", fields: [{ before: "", hint: "X" }], after: "— M15 close back inside" }));
  it("a line that starts with a field has no label", () => expect(row("[bias] today")).toEqual({ label: "", fields: [{ before: "", hint: "bias" }], after: "today" }));
  it("a flag or dash at the ends of a label is decoration", () => expect(row("📋 MEMO — [Day]").label).toBe("MEMO"));
});
