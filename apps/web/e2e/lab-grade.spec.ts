import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test } from "@playwright/test";

/** 3R-iii: the grading lab (in memory, nothing saved). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/grade", "/lab/grade/12-oct", "/lab/grade/19-nov/rule-break", "/lab/grade/19-nov/discretionary", "/lab/grade/done"];

for (const theme of THEMES)
  for (const route of ROUTES)
    test(`axe: ${route} in ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });

// A streamed route can leave a hidden copy of the page behind (see lab-trade.spec.ts): visible only.
const footer = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Score and verdict" }).filter({ visible: true });

test("375px: Next unanswered skips auto-checks, focuses without marking and leaves Undo intact", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  const bar = footer(page);
  const next = bar.getByRole("button", { name: "Next unanswered rule" });
  const bulk = bar.getByRole("button", { name: "Mark all 16 met" });
  await expect(next).toBeInViewport();
  expect((await next.boundingBox())!.y).toBeLessThan((await bulk.boundingBox())!.y);
  await expect(bar.getByRole("button", { name: /Tags 0\/2/ })).toBeVisible();
  const news = page.getByRole("radiogroup", { name: "News rules respected." });
  await next.click();
  const met = news.getByRole("radio", { name: "Met", exact: true });
  await expect(met).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(bar.getByRole("alert")).toHaveText("16 rules still to grade.");
  await expect(met).toBeFocused();
  await expect(met).toHaveAttribute("aria-checked", "false");
  await expect(bulk).toBeVisible();
  await expect(news).toBeInViewport({ ratio: 1 });
  const box = (await news.boundingBox())!;
  expect(box.y + box.height).toBeLessThan((await bar.boundingBox())!.y);
  await page.keyboard.press("Space");
  await expect(bar).toContainText("15 rules still to grade");
  await bar.getByRole("button", { name: "Save & next" }).click();
  const second = page.getByRole("radiogroup", { name: /Model logged before entry/ });
  await expect(second.getByRole("radio", { name: "Met", exact: true })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(bulk).toBeVisible();
  await next.press("Space");
  await expect(met).toBeFocused();
  await bulk.press("Space");
  await expect(next).toHaveCount(0);
  const marked = bar.getByRole("button", { name: "Marked", exact: true });
  await expect(marked).toBeFocused();
  await expect(marked).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(bar.getByRole("alert")).toContainText("Setups");
  await expect(bar.getByRole("button", { name: /Tags 0\/2/ })).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(next).toBeVisible();
});

test("Next unanswered skips folded sections and preserves hard misses, reasons and required picks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  const bar = footer(page);
  const next = bar.getByRole("button", { name: "Next unanswered rule" });
  const first = page.getByRole("region", { name: /^Context & Window/ });
  await first.getByRole("button", { name: /^Mark rest met/ }).click();
  await next.click();
  const liquidity = page.getByRole("region", { name: /^Liquidity & DXY/ });
  await expect(liquidity.getByRole("radio", { name: "Met", exact: true }).first()).toBeFocused();
  await first.getByRole("button", { name: "Fold" }).click();
  await page.keyboard.press("1");
  await next.press("Space");
  const hard = liquidity.getByRole("radiogroup", { name: /Not a dual sweep/ });
  await expect(hard.getByRole("radio", { name: "Met", exact: true })).toBeFocused();
  await expect(first.getByRole("list")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(hard.getByRole("radio", { name: "Missed" })).toBeFocused();
  await expect(hard.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.keyboard.press("Space");
  const reason = page.getByLabel("Reason (needed for a hard rule)");
  await expect(reason).toBeFocused();
  await next.click();
  await expect(liquidity.getByRole("radiogroup", { name: /V2: M5/ }).getByRole("radio", { name: "Met", exact: true })).toBeFocused();
  await page.keyboard.press("a");
  await expect(next).toHaveCount(0);
  await expect(hard.getByRole("radio", { name: "Missed" })).toHaveAttribute("aria-checked", "true");
  const save = bar.getByRole("button", { name: "Save & next" });
  await save.click();
  await expect(reason).toBeFocused();
  await reason.fill("Both sides swept");
  await save.click();
  await expect(bar.getByRole("alert")).toContainText("Setups");
  await expect(page.getByRole("region", { name: "Quick picks" }).getByRole("radio").first()).toBeFocused();
  await expect(page).toHaveURL(/19-nov$/);
});

test("the keyboard path grades 19 Nov and moves on; 12 Oct waits for its stop; then All graded", async ({ page }) => {
  await page.goto("/lab/grade");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("19 Nov 2026");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  // A = all met, S + Space = a setup, S + Space = the trend side, E + Space = an emotion.
  for (const key of ["a", "s", "Space", "s", "Space", "e", "Space"]) await page.keyboard.press(key);
  await expect(footer(page)).toContainText("All rules kept");
  await expect(footer(page)).toContainText("ready to save");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  await expect(page.getByRole("radio", { name: "SLQ", exact: true })).toHaveAttribute("aria-checked", "true");
  for (const key of ["a", "s", "Space", "s", "Space"]) await page.keyboard.press(key);
  await page.keyboard.press("Enter");
  await expect(footer(page).getByRole("alert")).toHaveText("Set the stop to save: without it the trade has no R, so no result.");
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);

  await page.getByLabel("Initial stop (needed for R)").fill("1.11979");
  await page.getByLabel("Initial stop (needed for R)").press("Enter");
  await expect(page).toHaveURL(/\/lab\/grade\/done$/);
  await expect(page.getByRole("heading", { name: "All graded" })).toBeVisible();
  await expect(page.getByText(/2 trades graded this session/)).toBeVisible();
  await expect(page.getByText(/All rules kept · 5\/5/).first()).toBeVisible();
});

test("Enter opens the graded session link while the next trade is incomplete", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  for (const key of ["a", "s", "Space", "s", "Space", "Enter"]) await page.keyboard.press(key);
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  const session = footer(page).getByRole("link", { name: "1 graded this session" });
  await session.focus();
  await expect(session).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/grade\/done$/);
  await expect(page.getByText(/1 trade graded this session/)).toBeVisible();
});

test("All graded keeps the saved score beside a rule break", async ({ page }) => {
  await page.goto("/lab/grade/19-nov/rule-break");
  await expect(footer(page)).toContainText("4/5");
  for (const key of ["s", "Space", "s", "Space", "e", "Space"]) await page.keyboard.press(key);
  await expect(footer(page)).toContainText("ready to save");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  await page.getByLabel("Initial stop (needed for R)").fill("1.11979");
  await page.getByLabel("Initial stop (needed for R)").press("Enter");
  for (const key of ["a", "s", "Space", "s", "Space", "Enter"]) await page.keyboard.press(key);
  await expect(page).toHaveURL(/\/lab\/grade\/done$/);
  await expect(page.getByText(/Rule break · 4\/5/)).toBeVisible();
});

test("by mouse: Mark rest met per section, then for the whole trade (V1.1 P0-6)", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  const sectionButtons = page.getByRole("button", { name: /^Mark rest met: / });
  const before = await sectionButtons.count();
  expect(before).toBeGreaterThan(1);
  await sectionButtons.first().click();
  await expect(sectionButtons).toHaveCount(before - 1);
  await expect(footer(page)).not.toContainText("All rules kept");
  await footer(page).getByRole("button", { name: /^Mark all \d+ met/ }).click();
  await expect(sectionButtons).toHaveCount(0);
  await expect(footer(page)).toContainText("All rules kept");
  await expect(footer(page).getByRole("button", { name: /^Mark all \d+ met/ })).toHaveCount(0);
  // The button stays where it was, so nothing slides under the pointer (ux-review).
  await expect(footer(page).getByRole("button", { name: /^All marked/ })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Control+z");
  await expect(footer(page)).not.toContainText("All rules kept");
});

test("a clean trade by mouse from the left column: Mark all met, the needed tags, Save (V1.1 quick picks)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  const picks = page.getByRole("region", { name: "Quick picks" });
  await footer(page).getByRole("button", { name: /^Mark all \d+ met/ }).click();
  for (const group of await picks.getByRole("radiogroup").all()) {
    const label = await group.getAttribute("aria-labelledby");
    if (label && (await page.locator(`[id="${label}"]`).textContent())?.includes("needed")) await group.getByRole("radio").first().click();
  }
  await expect(footer(page)).toContainText("ready to save");
  // Nothing needed sat below the fold: the picks are in view from the top of the page.
  expect((await picks.boundingBox())!.y).toBeLessThan(900);
  // From lg the needed tags and Emotion show once, in the rail (ui-reviewer).
  await expect(page.getByRole("radio", { name: "Calm" })).toHaveCount(1);
  // An emotion picked in the rail hands the keys back to the panel: Enter saves (ui-reviewer blocker).
  await picks.getByRole("radio", { name: "Calm" }).click();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
});

test("a double-click on Mark all met never saves the trade (ux-review, V1.1 P0-6)", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  // Pick the needed tags first, so the trade could be saved.
  for (const key of ["s", "Space", "s", "Space", "Escape"]) await page.keyboard.press(key);
  await footer(page).getByRole("button", { name: /^Mark all \d+ met/ }).dblclick();
  await expect(footer(page)).toContainText("ready to save");
  await expect(page).toHaveURL(/\/lab\/grade\/19-nov$/);
});

test("the score and Save sit in the left rail from 1024px, and in the bottom bar below it (V1.1 P0-6)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/grade/19-nov");
  const rules = page.getByRole("region", { name: "Model" });
  const rail = await footer(page).boundingBox();
  const right = await rules.boundingBox();
  expect(rail!.x + rail!.width).toBeLessThanOrEqual(right!.x);
  await page.setViewportSize({ width: 900, height: 900 });
  const bar = await footer(page).boundingBox();
  expect(bar!.y + bar!.height).toBeGreaterThan(850);
  await expect(footer(page).getByRole("button", { name: /^Save & next/ })).toBeVisible();
});

test("one permitted miss passes the model without claiming full adherence", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  await page.keyboard.press("a");
  await expect(footer(page)).toContainText("All rules kept");
  const check = page.locator("li[data-key]").filter({ has: page.getByRole("radio", { name: "N/A" }) }).first();
  await check.getByRole("radio", { name: "Missed" }).click();
  await expect(footer(page)).toContainText("4/5");
  await expect(footer(page)).toContainText("Passed model");
  await expect(footer(page)).not.toContainText("All rules kept");

  await page.setViewportSize({ width: 375, height: 812 });
  const mobileVerdict = footer(page).locator("p").filter({ hasText: "4/5 Passed model" });
  await expect(mobileVerdict).toBeVisible();
  expect(await mobileVerdict.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
});

test("a missed hard rule asks for its reason, and Undo puts it back", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  await page.keyboard.press("a");
  await expect(footer(page)).toContainText("All rules kept");
  // Move down to the first group with a hard rule, and press that rule's key.
  const sections = page.locator("section:has(> ul)");
  let digit = "";
  for (let i = 0; i < (await sections.count()) && !digit; i++) {
    const hard = sections.nth(i).locator("li", { hasText: "Hard rule" }).first();
    if (await hard.count()) digit = (await hard.getAttribute("data-key")) ?? "";
    else await page.keyboard.press("ArrowDown");
  }
  expect(digit).toMatch(/^[1-9]$/);
  await page.keyboard.press(digit);
  await expect(page.getByLabel("Reason (needed for a hard rule)")).toBeFocused();
  await expect(footer(page)).toContainText("4/5");
  await expect(footer(page)).toContainText("Rule break, review required");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect(footer(page)).toContainText("All rules kept");
});

test("the 375px verdict fits a 4/5 hard miss without truncation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/grade/19-nov/rule-break");
  const mark = footer(page).getByText("Rule break", { exact: true });
  await expect(mark).toBeVisible();
  await expect(footer(page)).toContainText("4/5");
  expect(await mark.evaluate((el) => el.parentElement!.scrollHeight <= el.parentElement!.clientHeight)).toBe(true);
});

test("discretionary reads Discretionary and flags the risk cap", async ({ page }) => {
  await page.goto("/lab/grade/19-nov/discretionary");
  await expect(footer(page)).toContainText("Discretionary");
  // Graded, but no rules-kept mark (Ikram, 11 Dec 2026): the verdict says Discretionary.
  await expect(footer(page).locator("[data-mark]")).toHaveCount(0);
  await expect(page.getByText(/above your 0.5% discretionary cap\. The risk cap never blocks saving\./)).toBeVisible();
  // Q120: over the cap is a warning, never a block.
  await expect(footer(page)).not.toContainText(/still to grade|Give a reason/);
});

test("keys typed in a field are text, not shortcuts", async ({ page }) => {
  await page.goto("/lab/grade/12-oct");
  const stop = page.getByLabel("Initial stop (needed for R)");
  // Auto-checked rules (V1.1 P1-10) may already be Met; "a" typed in the field must not mark the rest.
  const met = page.locator('[role=radio][aria-checked=true]', { hasText: "Met" });
  const before = await met.count();
  await stop.fill("1.1");
  await stop.press("a");
  await expect(footer(page)).not.toContainText("ready to save");
  await expect(met).toHaveCount(before);
});

test("from 1280px the queue is a left rail beside the panel; below it, a row above", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/grade");
  const nav = page.getByRole("navigation", { name: "Trades to grade" });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText("19 Nov 2026");
  const rail = (await nav.boundingBox())!;
  const panel = (await heading.boundingBox())!;
  expect(rail.x + rail.width).toBeLessThanOrEqual(panel.x);
  // A trade with no usable stop says so on its own line, with the warning mark.
  await expect(nav.getByRole("link", { name: /12 Oct/ })).toContainText("Stop needed");
  await page.setViewportSize({ width: 1100, height: 900 });
  const row = (await nav.boundingBox())!;
  expect(row.y + row.height).toBeLessThanOrEqual((await heading.boundingBox())!.y);
});
