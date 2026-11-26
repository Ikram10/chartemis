import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MODEL_TEMPLATES } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { FIXTURE_SECTIONS, gradedSections, hardRuleFor, hardRules, passMarkOf } from "./fixture-review";
import { sectionVerdict } from "@/lib/review/section-verdict";
import { WINDOW_NOTE } from "./fixture-tags";
import { FIXTURE_TRADES } from "./fixtures";

describe("the fixture reviews read the model templates (Phase 4A-ii)", () => {
  it("the three templates share the five graded sections the fixture screens show", () => {
    for (const m of MODEL_TEMPLATES) expect(gradedSections(m), m.name).toEqual(FIXTURE_SECTIONS);
    expect(FIXTURE_SECTIONS.map((s) => `${s.numeral} ${s.title}`)).toEqual(["I Context & Window", "II Liquidity & DXY", "III Trigger & Location", "IV Execution & Risk", "V Management"]);
  });

  it("numerals only with exactly five graded sections", () => {
    const four = { groups: MODEL_TEMPLATES[0]!.groups.filter((g) => g.graded).slice(0, 4) };
    expect(gradedSections(four).map((s) => s.numeral)).toEqual([null, null, null, null]);
  });

  it("the pass mark is 4 of 5, so a 4/5 review is within the rules and 3/5 is a rule break", () => {
    for (const t of FIXTURE_TRADES.filter((x) => x.stars !== null)) {
      const { verdict, aPlus } = sectionVerdict({ passed: t.stars!, total: 5, passMark: passMarkOf(t.model), automaticFail: t.autoFail !== null });
      expect(verdict === "rule-break", t.day).toBe(t.ruleBreak);
      expect(aPlus, t.day).toBe(t.stars === 5 && t.autoFail === null);
    }
  });

  it("automatic fails are the model's hard rules; Traditional SMC has no dual sweep rule", () => {
    expect(hardRules("Traditional SMC").map((r) => r.mistake)).toEqual(["no dxy confirmation", "wrong trigger"]);
    expect(hardRuleFor("SLQ", "no dxy confirmation").text).toBe("DXY swept and closed back inside on M15, before entry.");
    expect(() => hardRuleFor("Traditional SMC", "dual sweep violation")).toThrow(RangeError);
  });
});

/** Every .ts / .tsx file under a folder. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" || name.startsWith(".") ? [] : sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("doc text the lab copies", () => {
  it("the Execution Window note is audit_rubric §4's, word for word", () => {
    const doc = readFileSync(fileURLToPath(new URL("../../../../docs/trading/audit_rubric.md", import.meta.url)), "utf8");
    expect(doc).toContain(WINDOW_NOTE);
  });
});

describe("the old rubric, taxonomy and verdict config stays retired (Phase 4A-ii)", () => {
  it("no file reads it", () => {
    const here = fileURLToPath(new URL(".", import.meta.url));
    const files = [...sources(join(here, "..")), ...sources(join(here, "../../../../packages/core/src"))].filter((f) => !f.endsWith("fixture-review.test.ts"));
    const OLD = /\b(RUBRIC_STARS|RUBRIC_CRITERIA|RUBRIC_VERSION|RATING_SCALE|verdictForStars|AUTOMATIC_FAILS|AutomaticFailId|automaticFailsFor|validateAutoFail|DXY_DIRECTION_CHECK|A_PLUS_MODIFIER|A_PLUS_PROFILE_ANCHOR|MODEL_LABELS|TAXONOMY|TAXONOMY_VERSION|checkTradeTags|reviewVerdict|isAPlusExecution)\b|config\/(rubric|taxonomy)|review\/verdict/;
    const hits = files.filter((f) => OLD.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
