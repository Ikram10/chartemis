import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL(".", import.meta.url));
const source = (name: string) => readFileSync(dir + name, "utf8");

describe("shared controls keep gold and crimson for their meaning", () => {
  it("checked checkboxes and switches are neutral, never gold (Q26)", () => {
    for (const name of ["checkbox.tsx", "switch.tsx"]) {
      expect(source(name)).toContain("data-checked:bg-foreground");
      expect(source(name)).not.toMatch(/data-checked:[^\s"]*primary/);
    }
  });

  it("a disabled primary button is neutral: gold means an available action", () => {
    expect(source("button.tsx")).toContain("disabled:border-border disabled:bg-raised disabled:text-muted-foreground disabled:opacity-100");
  });

  it("a focused invalid control still shows the focus ring", () => {
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".tsx") && source(n).includes("aria-invalid:border-ochre"))) {
      expect(source(name), name).toContain("aria-invalid:focus-visible:border-ring");
    }
  });

  it("no shared control uses crimson: destructive is neutral, invalid is ochre (Q27)", () => {
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".tsx"))) {
      expect(source(name), name).not.toMatch(/(text|bg|border|ring)-(destructive|crimson)/);
    }
  });
});
