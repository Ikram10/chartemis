import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  activeRules,
  gradeScore,
  isAPlusExecution,
  isAPlusGrade,
  isBreakeven,
  missedRuleTags,
  MODEL_TEMPLATES,
  modelTemplate,
  TAG_LIBRARY_TEMPLATE,
  TAXONOMY,
  verdictOf,
  type ModelTemplateKey,
  type Outcome,
  type RuleResults,
  type TemplateRule,
} from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES, type FixtureTrade } from "./fixtures";
import { disciplineScore } from "./trades-data";

/**
 * Phase 3R-i-a: the new model templates against the trading docs, and the fixture month graded
 * the old way (stars, automatic fails) and the new way (graded sections, hard rules) side by side.
 */
const doc = (name: string) => readFileSync(fileURLToPath(new URL(`../../../../docs/trading/${name}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
/** Drops the Markdown emphasis and code marks and folds whitespace, so a clause matches its cell. */
const plain = (s: string) => s.replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();

const section1 = doc("audit_rubric.md").split("## 1.")[1]!.split("\n---")[0]!;
const rubricSection1 = plain(section1);
const COLUMNS = ["SLQ", "Traditional SMC", "SMC 2.0"] as const;
/** The rubric table's cells by "<star>|<column>", e.g. "2|SLQ". */
const CELLS = new Map<string, string>(
  section1
    .split("\n")
    .filter((line) => line.startsWith("| **⭐"))
    .flatMap((line) => {
      const cells = line.split("|").map((c) => c.trim());
      const star = /⭐ (\d)/.exec(cells[1]!)![1]!;
      return COLUMNS.map((col, i) => [`${star}|${col}`, plain(cells[i + 2]!)] as [string, string]);
    }),
);

/** The text a rule must come from: its own cell when its src names one, else the whole of §1. */
function sourceOf(src: string): string {
  const same = /^audit_rubric\.md §1 ⭐(\d) SMC 2\.0 \("Same as Traditional SMC\."\)$/.exec(src);
  if (same) {
    expect(CELLS.get(`${same[1]}|SMC 2.0`)).toBe("Same as Traditional SMC.");
    return CELLS.get(`${same[1]}|Traditional SMC`)!;
  }
  const cell = /^audit_rubric\.md §1 ⭐(\d) (SLQ|Traditional SMC|SMC 2\.0)$/.exec(src);
  return cell ? CELLS.get(`${cell[1]}|${cell[2]}`)! : rubricSection1;
}

const templateRules = (key?: ModelTemplateKey) =>
  MODEL_TEMPLATES.filter((t) => !key || t.key === key).flatMap((t) => activeRules(t).map(({ rule }) => rule as TemplateRule));

describe("model templates are built from audit_rubric §1, word for word", () => {
  it("the table has its 15 cells", () => {
    expect(CELLS.size).toBe(15);
  });

  for (const r of templateRules()) {
    it(`${r.id} is in its own cell (or its own line of §1)`, () => {
      const quote = r.quote ?? [r.text, r.detail].filter(Boolean).join(" ");
      expect(sourceOf(r.src)).toContain(plain(quote));
      // A rule that is not marked reworded must be its own quote.
      if (!r.reworded) expect(r.quote).toBeUndefined();
      expect(r.src).toMatch(/^audit_rubric\.md §1/);
    });
  }

  it("lists the few reworded rules for Ikram's approval", () => {
    expect(templateRules().filter((r) => r.reworded).map((r) => r.id)).toEqual([
      "slq.s2.no-dual-sweep",
      "slq.s3.trigger-matches-model",
      "slq.s0.a-plus",
      "smc.s3.trigger-matches-model",
      "smc.s0.a-plus",
      "smc-2-0.s3.trigger-matches-model",
      "smc-2-0.s0.a-plus",
    ]);
  });

  it("each template has the five stars as graded sections, in order, with pass mark 4 of 5", () => {
    for (const t of MODEL_TEMPLATES) {
      expect(t.groups.filter((g) => g.graded).map((g) => g.title)).toEqual(["Context & Window", "Liquidity & DXY", "Trigger & Location", "Execution & Risk", "Management"]);
      expect(t.passMark).toBe(0.8);
    }
  });

  it("the automatic fails are hard rules only where they apply (dual sweep: SLQ and SMC 2.0)", () => {
    const hard = (key: ModelTemplateKey) => templateRules(key).filter((r) => r.kind === "hard").map((r) => r.mistakeTagId);
    expect(hard("slq")).toEqual(["mistakes.dual-sweep-violation", "mistakes.no-dxy-confirmation", "mistakes.wrong-trigger"]);
    expect(hard("smc")).toEqual(["mistakes.no-dxy-confirmation", "mistakes.wrong-trigger"]);
    expect(hard("smc-2-0")).toEqual(["mistakes.dual-sweep-violation", "mistakes.no-dxy-confirmation", "mistakes.wrong-trigger"]);
  });

  it("every template tag is a tag of the current taxonomy (none invented)", () => {
    const known = new Set(TAXONOMY.flatMap((c) => c.tags.map((t) => t.value)));
    for (const c of TAG_LIBRARY_TEMPLATE) for (const t of c.tags) expect(known.has(t.value), t.value).toBe(true);
  });
});

/** The fixture month graded with the templates. */
const KEY: Readonly<Record<FixtureTrade["model"], ModelTemplateKey>> = { SLQ: "slq", "Traditional SMC": "smc", "SMC 2.0": "smc-2-0" };
const outcomeOf = (r: number): Outcome => (isBreakeven(r) ? "breakeven" : r > 0 ? "winner" : "loser");

/** The rule each failed star missed, from the fixtures.md "Failed-star reasons" (rules-auditor, 25 Nov). */
const MISSED_BY_DAY: Readonly<Record<string, readonly string[]>> = {
  "2 Nov": ["slq.s5.no-early-exit"],
  "3 Nov": ["slq.s2.v2-m5-manipulation", "slq.s4.limit-order"],
  "11 Nov": ["slq.s5.no-be-before-target"],
  "16 Nov": ["slq.s2.dxy-confirmed"],
};
const SLQ_V2 = ["slq frankfurt sweep asia", "slq lull sweep london"];
const SLQ_LONDON = ["slq london sweep asia", "slq frankfurt sweep asia"];

/**
 * The fixture's grade under its template: its failed-star reasons missed, the SLQ rules for the
 * other variation or session marked "na", everything else met.
 */
function fixtureGrade(t: FixtureTrade): RuleResults {
  const model = modelTemplate(KEY[t.model]);
  const results: Record<string, "met" | "missed" | "na"> = {};
  for (const { rule } of activeRules(model)) if (rule.kind !== "info") results[rule.id] = "met";
  if (model.id === "slq") {
    if (!SLQ_V2.includes(t.setup)) results["slq.s2.v2-m5-manipulation"] = "na";
    results[SLQ_LONDON.includes(t.setup) ? "slq.s5.ny-fixed-2r" : "slq.s5.london-profit-plan"] = "na";
  }
  for (const id of MISSED_BY_DAY[t.day] ?? []) {
    expect(id in results, id).toBe(true);
    results[id] = "missed";
  }
  return results;
}

describe("the fixture month grades the same under the new model system", () => {
  const reviewed = FIXTURE_TRADES.filter((t) => t.stars !== null);

  it("each failed star is explained by a missed rule in that star, and only there", () => {
    for (const t of reviewed) {
      const stars = (MISSED_BY_DAY[t.day] ?? []).map((id) => Number(/\.s(\d)\./.exec(id)![1]));
      expect([...new Set(stars)].sort(), t.day).toEqual([...t.failedStars].sort());
    }
  });

  it("every reviewed trade keeps its stars, rule-break verdict and A+", () => {
    for (const t of reviewed) {
      const model = modelTemplate(KEY[t.model]);
      const results = fixtureGrade(t);
      const outcome = outcomeOf(t.r);
      const score = gradeScore(model, results, outcome);
      expect(score, t.day).toMatchObject({ basis: "sections", passed: t.stars, total: 5, complete: true });
      expect(verdictOf({ model, results, outcome, discretionary: false }) === "rule-break", t.day).toBe(t.ruleBreak);
      expect(isAPlusGrade({ model, results, outcome, discretionary: false, unresolvedDataFlag: false }), t.day).toBe(
        isAPlusExecution(t.stars!, t.autoFail !== null, false),
      );
    }
  });

  it("an automatic fail still adds its Mistakes tag (16 Nov: no dxy confirmation)", () => {
    const t = reviewed.find((x) => x.autoFail)!;
    expect(t.day).toBe("16 Nov");
    expect(missedRuleTags(modelTemplate(KEY[t.model]), fixtureGrade(t), outcomeOf(t.r))).toContain("mistakes.no-dxy-confirmation");
  });

  it("the Discipline score (mean of graded-section pass rates) is unchanged: 91", () => {
    const rates = [1, 2, 3, 4, 5].map((star) => {
      const passed = reviewed.filter((t) => gradeScore(modelTemplate(KEY[t.model]), fixtureGrade(t), outcomeOf(t.r)).sections[star - 1]!.status === "passed").length;
      return (passed / reviewed.length) * 100;
    });
    const score = rates.reduce((a, b) => a + b, 0) / rates.length;
    expect(score).toBeCloseTo(disciplineScore(FIXTURE_TRADES).score!, 10);
    expect(Math.round(score)).toBe(91);
  });
});

const TEMPLATE_NAMES = /\b(MODEL_TEMPLATES?|MODEL_TEMPLATE_KEYS|TAG_LIBRARY_TEMPLATE|modelTemplate|tagId|TemplateRule|TemplateGroup|TemplateCategory|TRADING_TEMPLATE\w*)\b/;

describe("templates stay out of app code (Q-C)", () => {
  it("only lab/ and tests read the templates", () => {
    const root = fileURLToPath(new URL("..", import.meta.url));
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const file = path.join(dir, name);
        if (statSync(file).isDirectory()) {
          if (!(dir === root && name === "lab")) walk(file);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
        if (TEMPLATE_NAMES.test(readFileSync(file, "utf8"))) offenders.push(path.relative(root, file));
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });

  it("core's model rules never read the templates or Ikram's constants", () => {
    const dir = fileURLToPath(new URL("../../../../packages/core/src/models", import.meta.url));
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts")))
      expect(readFileSync(path.join(dir, name), "utf8"), name).not.toMatch(/from "\.\.\/(templates|config)/);
  });
});
