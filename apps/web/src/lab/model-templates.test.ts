import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  activeRules,
  gradeScore,
  isAPlusGrade,
  missedRuleTags,
  MODEL_TEMPLATES,
  modelTemplate,
  TAG_LIBRARY_TEMPLATE,
  verdictOf,
  type ModelTemplateKey,
  type TemplateRule,
} from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES, type FixtureTrade } from "./fixtures";
import { fixtureGrade, MISSED_BY_DAY, outcomeOf, TEMPLATE_OF_FIXTURE } from "./next-models-data";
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

  it("every template tag is written in audit_rubric §4 or playbook §8 (none invented)", () => {
    const docs = ["audit_rubric.md", "playbook.md"].map((f) => readFileSync(fileURLToPath(new URL(`../../../../docs/trading/${f}`, import.meta.url)), "utf8").toLowerCase()).join("\n");
    for (const c of TAG_LIBRARY_TEMPLATE) for (const t of c.tags) expect(docs.includes("`" + t.value.toLowerCase() + "`"), t.value).toBe(true);
  });
});

/** The fixture month graded with the templates (the same grading the lab screens show). */
const KEY = TEMPLATE_OF_FIXTURE;
const gradeOf = (t: FixtureTrade) => fixtureGrade(t, modelTemplate(KEY[t.model]));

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
      const results = gradeOf(t);
      const outcome = outcomeOf(t.r);
      const score = gradeScore(model, results, outcome);
      expect(score, t.day).toMatchObject({ basis: "sections", passed: t.stars, total: 5, complete: true });
      expect(verdictOf({ model, results, outcome, discretionary: false }) === "rule-break", t.day).toBe(t.ruleBreak);
      // The laurel rule (Q17): 5/5 with no automatic fail.
      expect(isAPlusGrade({ model, results, outcome, discretionary: false, unresolvedDataFlag: false }), t.day).toBe(t.stars === 5 && t.autoFail === null);
    }
  });

  it("an automatic fail still adds its Mistakes tag (16 Nov: no dxy confirmation)", () => {
    const t = reviewed.find((x) => x.autoFail)!;
    expect(t.day).toBe("16 Nov");
    expect(missedRuleTags(modelTemplate(KEY[t.model]), gradeOf(t), outcomeOf(t.r))).toContain("mistakes.no-dxy-confirmation");
  });

  it("the Discipline score (mean of graded-section pass rates) is unchanged: 91", () => {
    const rates = [1, 2, 3, 4, 5].map((star) => {
      const passed = reviewed.filter((t) => gradeScore(modelTemplate(KEY[t.model]), gradeOf(t), outcomeOf(t.r)).sections[star - 1]!.status === "passed").length;
      return (passed / reviewed.length) * 100;
    });
    const score = rates.reduce((a, b) => a + b, 0) / rates.length;
    expect(score).toBeCloseTo(disciplineScore(FIXTURE_TRADES).score!, 10);
    expect(Math.round(score)).toBe(91);
  });
});

const TEMPLATE_NAMES =
  /\b(MODEL_TEMPLATES?|MODEL_TEMPLATE_KEYS|TAG_LIBRARY_TEMPLATE|SETUP_TEMPLATES|modelTemplate|templatePayload|setupPayload|tagId|TemplateRule|TemplateGroup|TemplateCategory|TRADING_TEMPLATE\w*|INSTRUMENTS_TEMPLATE\w*|MIN_R_TEMPLATE|templateInstrument)\b/;
/** The one app file that reads the templates: it offers them and copies them into a user's own rows (3R-i-c, 3R-ii-a-3). */
const TEMPLATE_PATHS = [path.join("lib", "models", "templates.ts")];

describe("templates stay out of app code (Q-C)", () => {
  it("only lab/, tests and the template path read the templates", () => {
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
        if (TEMPLATE_PATHS.includes(path.relative(root, file))) continue;
        if (TEMPLATE_NAMES.test(readFileSync(file, "utf8"))) offenders.push(path.relative(root, file));
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });

  it("core's rule modules never read the templates or Ikram's constants (Q-C: every rule takes the user's settings)", () => {
    for (const area of ["models", "settings", "time", "trade", "progress", "accounts"]) {
      const dir = fileURLToPath(new URL(`../../../../packages/core/src/${area}`, import.meta.url));
      for (const name of readdirSync(dir).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts")))
        expect(readFileSync(path.join(dir, name), "utf8"), `${area}/${name}`).not.toMatch(/from "\.\.\/(templates|config\/rules)/);
    }
  });
});
