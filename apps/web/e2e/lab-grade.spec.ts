import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test } from "./test";

/** 3R-iii: the grading lab (in memory, nothing saved). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/grade",
  "/lab/grade/12-oct",
  "/lab/grade/19-nov/rule-break",
  "/lab/grade/19-nov/discretionary",
  "/lab/grade/19-nov/conflict",
  "/lab/grade/19-nov/saved-won",
  "/lab/grade/19-nov/hidden",
  "/lab/grade/9-nov/hidden",
  "/lab/grade/11-nov/hidden",
  "/lab/grade/12-oct/hidden",
  "/lab/grade/19-nov/hidden-scoped",
  "/lab/grade/11-nov/hidden-scoped",
  "/lab/grade/done",
];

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
  await expect(stop).toBeVisible();
  // Auto-checked rules (V1.1 P1-10) may already be Met; "a" typed in the field must not mark the rest.
  const met = page.locator('[role=radio][aria-checked=true]', { hasText: "Met" });
  const before = await met.count();
  await stop.fill("1.1");
  await stop.press("a");
  await expect(footer(page)).not.toContainText("ready to save");
  await expect(met).toHaveCount(before);
});

/** The bar's list of every trade in the queue (Ikram, 24 Dec 2026). */
const allTrades = async (page: import("@playwright/test").Page) => {
  await page.getByRole("button", { name: "All trades" }).click();
  const list = page.getByRole("menu", { name: "All trades" });
  await expect(list).toBeVisible();
  return list;
};

test("the queue is one bar over the trade: previous, next and where you are, across the full width", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/grade/19-nov");
  const nav = page.getByRole("navigation", { name: "Trades to grade" });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText("19 Nov 2026");
  await expect(page.getByText("Trade 1 of 2")).toBeVisible();
  await expect(nav.getByRole("button", { name: "Previous trade" })).toBeDisabled();
  const [arrows, title, score] = [(await nav.boundingBox())!, (await heading.boundingBox())!, (await page.getByRole("region", { name: "Score and verdict" }).filter({ visible: true }).boundingBox())!];
  expect(arrows.x + arrows.width).toBeLessThanOrEqual(title.x);
  expect(score.x).toBeLessThan(arrows.x);
  await nav.getByRole("link", { name: "Next trade" }).click();
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  await expect(heading).toContainText("12 Oct 2026");
  await expect(page.getByText("Trade 2 of 2")).toBeVisible();
  await expect(nav.getByRole("button", { name: "Next trade" })).toBeDisabled();
  await nav.getByRole("link", { name: "Previous trade" }).focus();
  // Enter on an arrow follows it; it never saves the grade.
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/grade\/19-nov$/);
});

test("All trades: one line each, trades that need a stop first, the open one marked, and letters never grade", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  const met = page.locator('[role=radio][aria-checked=true]', { hasText: "Met" });
  const before = await met.count();
  await page.getByRole("button", { name: "All trades" }).focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("menu", { name: "All trades" });
  await expect(list.getByRole("group").first()).toContainText("Stop needed");
  await expect(list.getByRole("group", { name: "Stop needed" }).getByRole("menuitem", { name: /12 Oct 2026/ })).toBeVisible();
  await expect(list.getByRole("group", { name: "November 2026" }).getByRole("menuitem", { name: /19 Nov 2026/ })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("a");
  await expect(met).toHaveCount(before);
  await list.getByRole("menuitem", { name: /12 Oct 2026/ }).click();
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  await expect(list).toHaveCount(0);
});

// ---------------------------------------------------------------- N02 (#174): Results-hidden grading

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

for (const theme of THEMES) {
  for (const width of [1440, 375] as const) {
    test(`results-hidden leak & reveal matrix (${theme} · ${width}px): win, loss, breakeven and missing-R`, async ({ page }) => {
      const cases = [
        { route: "/lab/grade/19-nov/hidden", leaked: ["+1.95R", "+$1,950.00", "09:57"], openTime: "08:42", revealed: ["+1.95R", "+$1,950.00", "08:42–09:57"] },
        { route: "/lab/grade/9-nov/hidden", leaked: ["−1.05R", "−$1,050.00", "-1.05R", "08:33"], openTime: "08:14", revealed: ["−1.05R", "−$1,050.00", "08:14–08:33"] },
        { route: "/lab/grade/11-nov/hidden", leaked: ["−0.04R", "−$40.00", "-0.04R", "14:58"], openTime: "14:22", revealed: ["−0.04R", "−$40.00", "14:22–14:58"] },
        { route: "/lab/grade/12-oct/hidden", leaked: ["+$1,040.00", "+1.76R"], openTime: "07:17", revealed: ["+$1,040.00"] },
      ] as const;

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });

      for (const c of cases) {
        await page.goto(c.route);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.getByRole("switch", { name: "Hide results" })).toHaveAttribute("aria-checked", "true");
        const tradeCard = page.getByRole("region", { name: "The trade" });
        await expect(tradeCard).toContainText("Hidden");
        await expect(tradeCard).toContainText("Opened");
        await expect(tradeCard).toContainText(c.openTime);
        const mainText = await page.locator("main").filter({ visible: true }).innerText();
        for (const token of c.leaked) {
          expect(mainText, `${c.route} (${theme} ${width}px) must not leak ${token}`).not.toContain(token);
        }
        // The list of trades hides R on ungraded ones while keeping Stop needed.
        const list = await allTrades(page);
        await expect(list).not.toContainText("+1.95R");
        await expect(list).toContainText("Stop needed");
        await page.keyboard.press("Escape");
        await expect(list).toHaveCount(0);
        // SnapshotPreview omits R while hidden.
        const details = page.locator("details").filter({ hasText: "What's saved with this grade", visible: true });
        if (await details.count()) {
          await details.locator("summary").click();
          await expect(details).toContainText("Results hidden · shown on reveal or save");
          for (const token of c.leaked) expect(await details.innerText()).not.toContain(token);
        }
        // Zero sideways overflow on mobile floor.
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${c.route} overflow (${theme} ${width}px)`).toBeLessThanOrEqual(0);

        // Reveal restores expected figures cleanly in both themes & viewports.
        await tradeCard.getByRole("button", { name: "Reveal result" }).click();
        await expect(tradeCard).toContainText("Result revealed");
        for (const token of c.revealed) {
          await expect(tradeCard).toContainText(token);
        }
      }

      // Missing stop (12-oct): typing a valid stop validates without leaking R or Net.
      await page.goto("/lab/grade/12-oct/hidden");
      const stop = page.getByLabel("Initial stop (needed for R)");
      await stop.fill("1.11979");
      await stop.blur();
      const tradeCard = page.getByRole("region", { name: "The trade" });
      await expect(tradeCard).toContainText("Stop set · R hidden until reveal");
      expect(await tradeCard.innerText()).not.toContain("+1.76R");
      expect(await tradeCard.innerText()).not.toContain("+$1,040.00");
    });
  }
}

test("H1 A & H2 A: keyboard H persists pre-hydration across SSR & reload, V reveals, and direct Save & next moves on with quiet saved summary", async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/grade/19-nov");
  const toggle = page.getByRole("switch", { name: "Hide results" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.locator('[aria-labelledby="grade-title"]').filter({ visible: true })).toBeFocused();

  // Press H to enable Hide results and persist to cookie + localStorage.
  await page.keyboard.press("h");
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("region", { name: "The trade" })).not.toContainText("+1.95R");
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "chartemis_grade_hide_results")?.value).toBe("1");

  // Pre-hydration check (H1 = A): SSR HTML with the cookie ALREADY masks R, Net, and closeTime before any JS runs.
  const ssrRes = await page.request.get("/lab/grade/19-nov");
  expect(ssrRes.ok()).toBe(true);
  const ssrHtml = await ssrRes.text();
  expect(ssrHtml).toContain("Hidden");
  expect(ssrHtml).not.toContain("+1.95R");
  expect(ssrHtml).not.toContain("+$1,950.00");
  expect(ssrHtml).not.toContain("09:57");

  // Pre-hydration check with JS disabled: initial render paints Hidden with zero outcome leakage.
  const noJsCtx = await browser.newContext({ javaScriptEnabled: false, baseURL });
  await noJsCtx.addCookies([{ name: "chartemis_grade_hide_results", value: "1", url: baseURL ?? "http://127.0.0.1:3100" }]);
  const noJsPage = await noJsCtx.newPage();
  await noJsPage.goto("/lab/grade/19-nov");
  const preHydrationText = await noJsPage.locator("main").innerText();
  expect(preHydrationText).toContain("Hidden");
  expect(preHydrationText).not.toContain("+1.95R");
  expect(preHydrationText).not.toContain("+$1,950.00");
  expect(preHydrationText).not.toContain("09:57");
  await noJsCtx.close();

  // Hard reload preserves Hide results = ON with zero leaked R.
  await page.reload();
  await expect(page.getByRole("switch", { name: "Hide results" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("region", { name: "The trade" })).not.toContainText("+1.95R");
  await expect(page.getByRole("region", { name: "The trade" })).toContainText("Hidden");

  // Direct Save & next (H2 = A) on standard model while hidden.
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  for (const key of ["a", "s", "Space", "s", "Space", "Enter"]) await page.keyboard.press(key);
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  // Saved 19 Nov shows in queue with R and in the quiet post-save status line, while 12 Oct stays hidden.
  const list = await allTrades(page);
  await expect(list.getByRole("group", { name: "Graded this session" })).toContainText("+1.95R");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("status").filter({ hasText: /Saved 19 Nov · \+1\.95R · All rules kept/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "The trade" })).not.toContainText("+$1,040.00");

  // Keyboard V reveals the current trade and announces via aria-live.
  await page.goto("/lab/grade/9-nov/hidden");
  await expect(page.locator('[aria-labelledby="grade-title"]').filter({ visible: true })).toBeFocused();
  await page.keyboard.press("v");
  await expect(page.getByRole("region", { name: "The trade" })).toContainText("−1.05R");
  await expect(page.getByRole("region", { name: "The trade" })).toContainText("−$1,050.00");
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: /Result revealed: −1\.05R/ })).toHaveCount(1);
});

test("outcome-scoped rules: breakeven reveal focuses matching rule, and restored scoped draft survives reload without leaking", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // Breakeven trade on outcome-scoped sample model (11-nov):
  await page.goto("/lab/grade/11-nov/hidden-scoped");
  await expect(page.getByText("3 result-dependent rules")).toBeVisible();
  await expect(page.getByText("Shown after you reveal the result")).toBeVisible();
  await expect(footer(page)).toContainText("so far");
  await expect(footer(page)).not.toContainText("ready to save");

  // SnapshotPreview shows "After reveal" for all 3 outcome-scoped rules while hidden.
  const details = page.locator("details").filter({ hasText: "What's saved with this grade", visible: true });
  await details.locator("summary").click();
  await expect(details.getByText("After reveal")).toHaveCount(3);

  // Finish Phase 1 (always rules + required tags): CTA becomes Reveal to finish.
  for (const key of ["a", "s", "Space", "s", "Space"]) await page.keyboard.press(key);
  const revealBtn = footer(page).getByRole("button", { name: "Reveal to finish" });
  await expect(revealBtn).toBeVisible();
  await revealBtn.click();

  // Only the breakeven-scoped rule unlocks and receives focus.
  const beRule = page.getByRole("radiogroup", { name: "Sample: moved to breakeven only after model condition." });
  await expect(beRule).toBeVisible();
  await expect(beRule.getByRole("radio", { name: "Met", exact: true })).toBeFocused();
  await expect(page.getByText("Result-dependent", { exact: true })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: /held winner to planned target/ })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: /honoured initial stop on loss/ })).toHaveCount(0);

  // Restored draft with previously answered outcome-scoped rule (19-nov win):
  await page.goto("/lab/grade/19-nov/hidden-scoped");
  await page.getByRole("button", { name: "Reveal result" }).click();
  const winRule = page.getByRole("radiogroup", { name: "Sample: held winner to planned target without early exit." });
  await expect(winRule).toBeVisible();
  await winRule.getByRole("radio", { name: "Missed" }).click();
  // Auto mistake tag "Pre-target exit" appears when revealed.
  await expect(page.getByRole("region", { name: "Tags" })).toContainText(/Pre-target exit.*added by a missed rule/);

  // Reload: opens hidden again; scoped answer is preserved in draft, auto mistake tag suppressed until reveal.
  await page.reload();
  await expect(page.getByRole("region", { name: "Management" }).getByText("3 result-dependent rules")).toBeVisible();
  await expect(page.getByRole("region", { name: "Tags" })).not.toContainText("added by a missed rule");
  await page.getByRole("button", { name: "Reveal result" }).click();
  await expect(winRule.getByRole("radio", { name: "Missed" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("region", { name: "Tags" })).toContainText(/Pre-target exit.*added by a missed rule/);
});

test("H3 A: veiled AttachmentGallery suppresses list() reads and previews across real paste and drop events until Show", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/grade/19-nov/hidden");
  await expect(page.locator('[aria-labelledby="grade-title"]').filter({ visible: true })).toBeFocused();

  const galleryWrap = page.locator("[data-lab-attachments-list-calls]");
  await expect(galleryWrap).toHaveAttribute("data-lab-attachments-list-calls", "0");
  await expect(galleryWrap).toContainText("Screenshots hidden (1)");
  await expect(galleryWrap.locator("img")).toHaveCount(0);

  // 1. Real clipboard `paste` event on the page while veiled: uploads and remains veiled with 0 list() calls & 0 <img>.
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const file = new File([bytes], "pasted.png", { type: "image/png" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const ev = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt });
    document.body.dispatchEvent(ev);
  }, TINY_PNG_BASE64);
  await expect(galleryWrap).toContainText("Screenshots hidden (2)");
  await expect(galleryWrap).toContainText("Preview stays hidden until you show or reveal");
  await expect(galleryWrap).toHaveAttribute("data-lab-attachments-list-calls", "0");
  await expect(galleryWrap.locator("img")).toHaveCount(0);

  // 2. Real drag-and-drop `drop` event onto the veiled gallery section: uploads and remains veiled with 0 list() calls & 0 <img>.
  await galleryWrap.locator("section").evaluate((section, b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const file = new File([bytes], "dropped.png", { type: "image/png" });
    const dt = new DataTransfer();
    dt.items.add(file);
    section.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
    section.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, TINY_PNG_BASE64);
  await expect(galleryWrap).toContainText("Screenshots hidden (3)");
  await expect(galleryWrap).toContainText("Preview stays hidden until you show or reveal");
  await expect(galleryWrap).toHaveAttribute("data-lab-attachments-list-calls", "0");
  await expect(galleryWrap.locator("img")).toHaveCount(0);

  // 3. Clicking Show triggers backend.list() once and shows pre-attached + pasted + dropped thumbnails.
  await galleryWrap.getByRole("button", { name: "Show" }).click();
  await expect(galleryWrap).toHaveAttribute("data-lab-attachments-list-calls", "1");
  await expect(galleryWrap.locator("img")).toHaveCount(3);
});

test("H4 A: single-trade backtest session has zero DOM leak from Enter through Reveal across drawer and every underlying result cell", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Turn Hide results ON via cookie + localStorage before entering the single-trade session.
  await page.context().addCookies([{ name: "chartemis_grade_hide_results", value: "1", url: baseURL ?? "http://127.0.0.1:3100" }]);
  await page.addInitScript(() => window.localStorage.setItem("chartemis.grade.hideResults", "1"));

  await page.goto("/lab/app-shell/backtest/single");
  await expect(page.getByText("No trades yet")).toBeVisible();

  // Fill a winning EUR/USD trade in the quick-entry row.
  const entryRegion = page.getByRole("region", { name: /^Next trade/ }).filter({ visible: true });
  await entryRegion.getByLabel(/^Open/).fill("08:30");
  await entryRegion.getByLabel("Close", { exact: true }).fill("09:15");
  await entryRegion.getByLabel("Entry", { exact: true }).fill("1.08500");
  await entryRegion.getByLabel("Stop", { exact: true }).fill("1.08400");
  await entryRegion.getByLabel("Exit", { exact: true }).fill("1.08700");

  // Install a MutationObserver BEFORE Enter to catch any transient 1-frame flash in the drawer or underlying session DOM.
  await page.evaluate(() => {
    const forbidden = ["+1.95R", "+$1,950.00", "1 / 0 / 0", "09:57", "Manual"];
    const leaks: string[] = [];
    const scan = () => {
      for (const sel of [
        'section[aria-label="This session so far"]',
        'section[aria-labelledby="session-trades"]',
        '[data-slot="sheet-content"]',
      ]) {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) continue;
        const text = el.innerText;
        for (const token of forbidden) {
          if (text.includes(token)) leaks.push(`${sel} leaked ${token}`);
        }
      }
    };
    const obs = new MutationObserver(scan);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    (window as unknown as { __backtestLeakObs?: MutationObserver; __backtestLeaks?: string[] }).__backtestLeakObs = obs;
    (window as unknown as { __backtestLeaks?: string[] }).__backtestLeaks = leaks;
  });

  await entryRegion.getByLabel("Exit", { exact: true }).press("Enter");

  // Grading drawer opens in results-hidden mode AND masks underlying single-trade session figures in the DOM.
  const drawer = page.locator('[data-slot="sheet-content"]');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("switch", { name: "Hide results" })).toHaveAttribute("aria-checked", "true");
  await expect(drawer.getByRole("region", { name: "The trade" })).toContainText("Hidden");

  // Sheet makes background inert/aria-hidden while open, so inspect the visible background DOM directly.
  const strip = page.locator('section[aria-label="This session so far"]');
  await expect(strip).toContainText("All 1 logged, graded or not: Hidden");
  await expect(strip.locator("dd").first()).toHaveText("Hidden");
  await expect(strip).toContainText("W / BE / L");
  const stripText = await strip.innerText();
  expect(stripText).not.toContain("+1.95R");
  expect(stripText).not.toContain("1 / 0 / 0");

  // Verify EVERY underlying result cell in the session trades row (Exit cell = col 5, Net R cell = col 6).
  const table = page.locator('section[aria-labelledby="session-trades"]');
  const firstRowCells = table.locator("tbody tr").first().locator("td");
  await expect(firstRowCells.nth(4)).toHaveText("Hidden");
  await expect(firstRowCells.nth(5)).toHaveText("Hidden");
  expect(await table.innerText()).not.toContain("+1.95R");

  // Confirm ZERO transient leakage occurred on any DOM mutation from Enter until before Reveal!
  const leaks = await page.evaluate(() => {
    const w = window as unknown as { __backtestLeakObs?: MutationObserver; __backtestLeaks?: string[] };
    w.__backtestLeakObs?.disconnect();
    return w.__backtestLeaks ?? [];
  });
  expect(leaks).toEqual([]);

  // Revealing inside the drawer unmasks both the drawer and every underlying session result figure.
  await drawer.getByRole("button", { name: "Reveal result" }).click();
  await expect(drawer.getByRole("region", { name: "The trade" })).toContainText("+1.95R");
  await expect(strip).toContainText("+1.95R");
  await expect(strip).toContainText("1 / 0 / 0");
  await expect(firstRowCells.nth(5)).toContainText("+1.95R");
});

test("375px: resumable mobile review persists across offline edits and reload, and jumps to next decision", async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  const news = page.getByRole("radiogroup", { name: "News rules respected." });
  await news.getByRole("radio", { name: "Met", exact: true }).click();

  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: /Offline/ })).toBeVisible();
  const modelLogged = page.getByRole("radiogroup", { name: /Model logged before entry/ });
  await modelLogged.getByRole("radio", { name: "Met", exact: true }).click();
  await context.setOffline(false);

  await page.reload();
  const resume = page.getByRole("status").filter({ hasText: "Resuming draft" });
  await expect(resume).toBeVisible();
  await expect(resume).toContainText("14 rules left to grade");
  await resume.getByRole("button", { name: "Resume at next decision" }).click();
  await expect(page.locator("ul [role='radiogroup'] button[role='radio'][aria-checked='false']:focus")).toHaveText("Met");
  await expect(page.getByRole("button", { name: "Add, paste, or drop a screenshot" })).toBeVisible();
});

test("375px: draft conflict and saved grade winning resolve cleanly via both choices", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/grade/19-nov/conflict");
  const alert = page.getByRole("alert").filter({ hasText: "changed on another device" });
  await expect(alert).toContainText("This device: 2 rules");
  await expect(alert).toContainText("Other device: 4 rules · 1 tag · 4/5 stars · calm");
  await alert.getByRole("button", { name: "Use the other device's" }).click();
  await expect(alert).toHaveCount(0);
  await expect(footer(page)).toContainText("14 rules still to grade");

  // Also verify "Keep this one" preserves the local 2-rule draft.
  await page.goto("/lab/grade/19-nov/conflict");
  const alertKeep = page.getByRole("alert").filter({ hasText: "changed on another device" });
  await alertKeep.getByRole("button", { name: "Keep this one" }).click();
  await expect(alertKeep).toHaveCount(0);
  await expect(footer(page)).toContainText("16 rules still to grade");

  await page.goto("/lab/grade/19-nov/saved-won");
  const savedAlert = page.getByRole("alert").filter({ hasText: "saved grade wins" });
  await expect(savedAlert).toBeVisible();
  const snapshotHost = page.locator('[data-saved-snapshot]:not([data-saved-snapshot=""])').first();
  const beforeRaw = await snapshotHost.getAttribute("data-saved-snapshot");
  expect(beforeRaw).toBeTruthy();
  const beforeSnapshot = JSON.parse(beforeRaw!);
  await savedAlert.getByRole("button", { name: "Drop this draft" }).click();
  await expect(savedAlert).toHaveCount(0);
  const afterDropRaw = await snapshotHost.getAttribute("data-saved-snapshot");
  expect(afterDropRaw).toBeTruthy();
  expect(JSON.parse(afterDropRaw!)).toEqual(beforeSnapshot);

  // Also verify "Keep this one" on saved-won keeps the local 2-rule draft and leaves the saved snapshot unchanged.
  await page.goto("/lab/grade/19-nov/saved-won");
  const freshBeforeRaw = await snapshotHost.getAttribute("data-saved-snapshot");
  expect(freshBeforeRaw).toBeTruthy();
  const freshBeforeSnapshot = JSON.parse(freshBeforeRaw!);
  const savedAlertKeep = page.getByRole("alert").filter({ hasText: "saved grade wins" });
  await savedAlertKeep.getByRole("button", { name: "Keep this one" }).click();
  await expect(savedAlertKeep).toHaveCount(0);
  await expect(footer(page)).toContainText("16 rules still to grade");
  const afterKeepRaw = await snapshotHost.getAttribute("data-saved-snapshot");
  expect(afterKeepRaw).toBeTruthy();
  expect(JSON.parse(afterKeepRaw!)).toEqual(freshBeforeSnapshot);
});

test("C04 & N02: conflicting draft masks results until Reveal and preserves Space/Enter after resolution", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/grade/19-nov/conflict");
  await page.getByRole("switch", { name: "Hide results" }).click();
  await expect(page.getByRole("switch", { name: "Hide results" })).toHaveAttribute("aria-checked", "true");
  const conflictAlert = page.getByRole("alert").filter({ hasText: "changed on another device" });
  await expect(conflictAlert).toBeVisible();
  expect(await page.getByRole("main").innerText()).not.toContain("+1.95R");

  await conflictAlert.getByRole("button", { name: "Use the other device's" }).click();
  await expect(conflictAlert).toHaveCount(0);
  expect(await page.getByRole("main").innerText()).not.toContain("+1.95R");

  await footer(page).getByRole("button", { name: "Next unanswered rule" }).click();
  const labelId = await page.getByRole("main").locator("ul [role='radiogroup']:has(button[role='radio']:focus)").getAttribute("aria-labelledby");
  const targetMet = page.getByRole("main").locator(`ul [role='radiogroup'][aria-labelledby='${labelId}']`).getByRole("radio", { name: "Met", exact: true });
  await expect(targetMet).toBeFocused();
  await page.keyboard.press("Space");
  await expect(targetMet).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Enter");
  await expect(footer(page).getByRole("alert")).toContainText("still to grade");
  await expect(targetMet).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Reveal result" }).click();
  await expect(page.getByRole("region", { name: "The trade" })).toContainText("+1.95R");
});

test("C04 & N02: recovered draft preserves Space rule selection, Enter Save-only, and Hide results masking until Reveal", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("switch", { name: "Hide results" }).click();
  await expect(page.getByRole("switch", { name: "Hide results" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  expect(await page.getByRole("main").innerText()).not.toContain("+1.95R");

  // Mark one rule via Space, then reload to recover the draft with Hide results still active.
  const firstUnanswered = page.locator("ul [role='radiogroup'] button[role='radio'][aria-checked='false']").first();
  await firstUnanswered.focus();
  await page.keyboard.press("Space");
  await page.reload();

  await expect(page.getByRole("switch", { name: "Hide results" })).toHaveAttribute("aria-checked", "true");
  expect(await page.getByRole("main").innerText()).not.toContain("+1.95R");
  const resume = page.getByRole("status").filter({ hasText: "Resuming draft" });
  await expect(resume).toBeVisible();
  await resume.getByRole("button", { name: "Resume at next decision" }).click();

  // Space marks the focused unanswered rule; Enter runs Save validation only without toggling.
  const labelId = await page.locator("ul [role='radiogroup']:has(button[role='radio']:focus)").getAttribute("aria-labelledby");
  const targetMet = page.locator(`ul [role='radiogroup'][aria-labelledby='${labelId}']`).getByRole("radio", { name: "Met", exact: true });
  await expect(targetMet).toBeFocused();
  await expect(targetMet).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Space");
  await expect(targetMet).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Enter");
  await expect(footer(page).getByRole("alert")).toContainText("still to grade");
  await expect(targetMet).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Reveal result" }).click();
  await expect(page.getByRole("region", { name: "The trade" })).toContainText("+1.95R");
});

for (const route of ["/lab/grade/19-nov/conflict", "/lab/grade/19-nov/saved-won"] as const) {
  for (const vp of [{ w: 375, h: 812 }, { w: 1440, h: 900 }] as const) {
    for (const theme of THEMES) {
      test(`matrix (${vp.w}px · ${theme}): ${route} passes axe with zero horizontal overflow`, async ({ page }) => {
        await page.setViewportSize({ width: vp.w, height: vp.h });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
        await page.goto(route);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        const results = await new AxeBuilder({ page: await settled(page) }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
      });
    }
  }
}

test("N2: Enter on an ordinary button in the panel activates it and never saves", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  await page.getByRole("button", { name: "All trades" }).press("Enter");
  await expect(page.getByRole("menu", { name: "All trades" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(footer(page).getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("19 Nov");
});

test("? lists the shortcuts; no button on screen does (Ikram, 24 Dec 2026)", async ({ page }) => {
  await page.goto("/lab/grade/19-nov");
  await expect(page.getByRole("button", { name: "Keyboard shortcuts" })).toHaveCount(0);
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Grading shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test.describe("N1: the queue at 375px", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("the bar and its list stay inside the screen width, with times in HH:MM", async ({ page }) => {
    await page.goto("/lab/grade/19-nov");
    const list = await allTrades(page);
    const row = list.getByRole("menuitem", { name: /12 Oct/ });
    await expect(row).toContainText(/\d\d:\d\d/);
    await expect(row).not.toContainText(/\d\d:\d\d:\d\d/);
    const box = (await list.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    // Once the list has finished opening.
    await expect.poll(async () => (await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // It opens on the trade without moving the page behind it.
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
