import { execSync } from "node:child_process";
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

  it("one-of-many controls and pickable chips have no outline at rest, and keep a focus ring (V1.1 P0-2)", () => {
    const panel = readFileSync(dir + "../grading/grade-panel.tsx", "utf8");
    const frame = readFileSync(dir + "../grading/grade-frame.tsx", "utf8");
    const segments = readFileSync(dir + "../segmented-control.tsx", "utf8");
    for (const [name, text] of [["grade-panel", panel], ["grade-frame", frame]] as const) {
      expect(text, name).not.toContain("ring-[var(--control-border)]");
      expect(text, name).toContain("focus-visible:outline-ring");
    }
    expect(segments).toContain("focus-visible:ring-ring");
    const css = readFileSync(dir + "../../app/globals.css", "utf8");
    const active = css.slice(css.indexOf("@utility segment-active"), css.indexOf("}", css.indexOf("@utility segment-active")));
    expect(active).not.toContain("inset 0 0 0 1px var(--control-border)");
  });

  it("selected segments and chips carry a brass ring (3:1, contrast test), never a solid ink fill (P0-2; design refresh 7 Dec 2026)", () => {
    const css = readFileSync(dir + "../../app/globals.css", "utf8");
    const block = (name: string) => {
      const start = css.indexOf(`@utility ${name}`);
      return css.slice(start, css.indexOf("@utility", start + 1));
    };
    expect(block("segment-active")).toContain("inset 0 0 0 1px var(--ct-brass)");
    expect(block("chip-on")).toContain("inset 0 0 0 1px var(--ct-brass)");
    expect(block("chip-on")).not.toMatch(/background-color: var\(--ct-foreground\)/);
  });

  it("brass is never text outside the Midnight shell: Marble brass is 3:1 for lines and edges, not 4.5:1 for text (design refresh)", () => {
    const hits = execSync(`grep -rln --include=*.tsx "text-brass" ${dir}.. || true`, { encoding: "utf8" }).split("\n").filter(Boolean);
    expect(hits.map((f) => f.split("/").slice(-2).join("/"))).toEqual(["shell/sidebar.tsx"]);
  });

  it("KPI figures show their settled value at once: no count-up (V1.1 P0-4)", () => {
    const widget = readFileSync(dir + "../stat-widget.tsx", "utf8");
    expect(widget).not.toContain("requestAnimationFrame");
    expect(readFileSync(dir + "../../app/globals.css", "utf8")).not.toContain("--duration-count-up");
  });

  it("page headers carry no slogan, and nothing shows the old header slogan (V1.1 P0-5)", () => {
    expect(readFileSync(dir + "../shell/page-header.tsx", "utf8")).not.toContain("slogan");
    for (const f of ["../dashboard/dashboard-page.tsx", "../dashboard/app-dashboard.tsx", "../../lab/reports-page.tsx", "../../app/(app)/page.tsx", "../../app/(app)/reports/live-reports-page.tsx"]) {
      expect(readFileSync(dir + f, "utf8"), f).not.toContain("Trust the data");
    }
  });
});
