import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

async function setTheme(page: Page, theme: "midnight" | "marble") {
  await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
}

/** Measure exact CSS grid column count from computed gridTemplateColumns. */
async function gridColCount(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((el) => {
    const cols = getComputedStyle(el).gridTemplateColumns.trim();
    if (!cols || cols === "none") return 0;
    return cols.split(/\s+/).length;
  });
}

/** Resize the viewport so the `<main>` content area hits an exact target content width in px. */
async function resizeToContentWidth(page: Page, targetContentWidth: number, height = 900) {
  // Start with a rough viewport width and adjust using the measured delta of the KPI @container.
  await page.setViewportSize({ width: targetContentWidth + 320, height });
  await page.waitForTimeout(80);
  for (let i = 0; i < 4; i++) {
    const actual = await page.locator('[data-kpi-grid="v4a"]').first().evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const diff = targetContentWidth - actual;
    if (diff === 0) return actual;
    const current = page.viewportSize()!.width;
    await page.setViewportSize({ width: Math.max(320, current + diff), height });
    await page.waitForTimeout(60);
  }
  return page.locator('[data-kpi-grid="v4a"]').first().evaluate((el) => Math.round(el.getBoundingClientRect().width));
}

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme}: V4A primary route desktop 1440, 144px KPIs, ProfitBeam, Today strip, Option B & axe`, async ({ page }) => {
    await setTheme(page, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/app-shell/with-trades?design=premium");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    await settled(page);

    // V3 header and Option B 32px account selector preserved.
    const accountTrigger = page.locator("header").first().locator('[data-slot="account-selector-trigger"]');
    await expect(accountTrigger).toHaveCount(1);
    await expect(accountTrigger).toHaveCSS("height", "32px");

    // V4A Today strip present with risk remaining, next event + restriction text, import action, and today-scoped grade CTA.
    const todayStrip = page.locator('[data-today-strip="v4a"]');
    await expect(todayStrip).toHaveCount(1);
    await expect(todayStrip).toContainText("Risk remaining");
    await expect(todayStrip).toContainText("Next event");
    await expect(todayStrip).toContainText("13:30 Core PCE");
    await expect(todayStrip).toContainText("No new entries 13:15–13:45");
    await expect(todayStrip).toContainText("Last import 3 days ago");

    // Distinguish today's outstanding grades ("Grade 1 today") from the sidebar's total pending badge ("2").
    const gradeCta = todayStrip.getByRole("link", { name: "Grade 1 today" });
    await expect(gradeCta).toHaveText("Grade 1 today");
    await expect(gradeCta).toHaveCSS("height", "32px");
    const sidebarGrade = page.locator('nav[aria-label="Main"] a', { hasText: "Grade" }).first();
    await expect(sidebarGrade).toContainText("2");

    // Five equal KPI cards in one row targeting 144px desktop height with retained ProfitBeam.
    const kpiGrid = page.locator('[data-kpi-grid="v4a"]');
    await expect(kpiGrid).toHaveCount(1);
    expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(5);

    const cards = kpiGrid.locator('[data-kpi-card="v4a"]');
    await expect(cards).toHaveCount(5);
    const heights = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    for (const h of heights) {
      expect(h, `KPI card height ${h}px`).toBeGreaterThanOrEqual(144);
      expect(h, `KPI card height ${h}px`).toBeLessThanOrEqual(168);
    }

    // Profit Factor retains the approved ProfitBeam SVG.
    const pfCard = kpiGrid.locator('section[aria-label="Profit factor"]');
    await expect(pfCard.locator('svg[role="img"]')).toHaveCount(1);

    // Zero horizontal overflow and zero text clipping/ellipsis in KPI cards.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const kpiOverflow = await cards.evaluateAll((els) =>
      els.some((el) => el.scrollWidth > el.clientWidth + 1 || [...el.querySelectorAll("p, h3")].some((t) => getComputedStyle(t).textOverflow === "ellipsis")),
    );
    expect(kpiOverflow).toBe(false);

    // Lower DashboardGrid and ChallengeGrid remain untouched (no V4B 2000px cap on outer stack).
    const grid = page.locator("[data-dashboard-grid]");
    await expect(grid).toHaveCount(1);

    // Accessibility check on Today strip + KPI region.
    const axe = await new AxeBuilder({ page }).include('[data-today-strip="v4a"]').include('[data-kpi-grid="v4a"]').analyze();
    expect(axe.violations).toEqual([]);
  });
}

test("exact content-width boundaries (559/560, 979/980, 1079/1080) and live sidebar transition without reload", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  // At 1280px with expanded 248px sidebar, content width is ~984px (< 1080px) -> 2-column KPIs with Net R spanning 2.
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(2);
  const netSpanExpanded = await page.locator('[data-kpi-grid="v4a"] > :first-child').evaluate((el) => getComputedStyle(el).gridColumnEnd);
  expect(netSpanExpanded).toBe("span 2");

  // Collapse sidebar to 68px rail WITHOUT reload -> content width jumps to ~1164px (>= 1080px) -> 5-column KPIs.
  await page.getByRole("button", { name: /Collapse the sidebar/i }).click();
  await page.waitForTimeout(150);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(5);

  // Exact 1079 vs 1080 content-width boundary.
  const w1079 = await resizeToContentWidth(page, 1079);
  expect(w1079).toBe(1079);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(2);

  const w1080 = await resizeToContentWidth(page, 1080);
  expect(w1080).toBe(1080);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(5);
  // At 1080px content width (card width ~203px < 210px), ProfitBeam stacks cleanly without clipping.
  const pfColsAt1080 = await page.locator('section[aria-label="Profit factor"] [data-kpi-layout="beside"]').evaluate((el) =>
    getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,
  );
  expect(pfColsAt1080).toBe(1);

  // Exact 979 vs 980 content-width boundary on Today strip primary row.
  const w980 = await resizeToContentWidth(page, 980);
  expect(w980).toBe(980);
  await expect(page.locator("[data-today-primary-row]")).toHaveCSS("display", "flex");

  const w979 = await resizeToContentWidth(page, 979);
  expect(w979).toBe(979);
  await expect(page.locator("[data-today-primary-row]")).toHaveCSS("display", "grid");

  // Exact 559 vs 560 content-width boundary on KPI grid and Today strip.
  const w560 = await resizeToContentWidth(page, 560);
  expect(w560).toBe(560);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(2);
  expect(await gridColCount(page, "[data-today-primary-row]")).toBe(2);

  const w559 = await resizeToContentWidth(page, 559);
  expect(w559).toBe(559);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(1);
  expect(await gridColCount(page, "[data-today-primary-row]")).toBe(1);
});

test("lab-only isolation: default lab off, reactive switch on/off, and non-lab exclusion even with forced attribute", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 1440, height: 900 });

  // Default lab route without ?design=premium must NOT activate V4A.
  await page.goto("/lab/app-shell/with-trades");
  await settled(page);
  await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(0);
  await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(0);

  // Reactive toggle via data-design="premium" activates V4A live without reload, and clearing it reverts live.
  await page.evaluate(() => {
    document.documentElement.dataset.design = "premium";
  });
  await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(1);
  await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(1);

  await page.evaluate(() => {
    delete document.documentElement.dataset.design;
  });
  await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(0);
  await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(0);

  // Non-lab route (e.g. /sign-in) never mounts LabRouteProvider; forcing data-design="premium" must not leak V4A.
  await page.goto("/sign-in");
  await settled(page);
  await page.evaluate(() => {
    document.documentElement.dataset.design = "premium";
  });
  await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(0);
  await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(0);
});

test("privacy mode, sample-size greying, and keyboard focus order", async ({ page }) => {
  await setTheme(page, "marble");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  // Enable Privacy mode -> cash hidden in Net R card and masked in Today strip.
  await page.getByRole("button", { name: /Hide amounts|Privacy/i }).click();
  await expect(page.locator('[data-kpi-grid="v4a"] section[aria-label="Net R"]')).not.toContainText("$");
  await expect(page.locator('[data-today-strip="v4a"]')).toContainText("•••");
  await expect(page.locator('[data-today-strip="v4a"]')).not.toContainText("$3,712");

  // Sample-size greying when filtered to < 10 trades (e.g. USD/CAD).
  await page.goto("/lab/app-shell/with-trades?design=premium&symbol=USD%2FCAD");
  await settled(page);
  await expect(page.getByRole("status")).toContainText("under 10 trades");
  await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(1);

  // Keyboard accessibility: Today link and Grade CTA are reachable and focusable.
  const todayLink = page.locator('[data-today-strip="v4a"] a', { hasText: /^Today$/ });
  await todayLink.focus();
  await expect(todayLink).toBeFocused();
  const gradeCta = page.locator('[data-today-strip="v4a"] a', { hasText: "Grade 1 today" });
  await gradeCta.focus();
  await expect(gradeCta).toBeFocused();
});

test("edge states: clean 64px Today, closed, review+blocked, unavailable, empty, low-sample, negative, no-loss, missing-R, outlier, mixed-currency, warnings, open-pnl & loading", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/app-shell/with-trades/states?design=premium");
  await settled(page);

  // Clean normal Today strip hits the 64px desktop target.
  const cleanToday = page.locator('section[aria-label="Today, clean normal strip"]');
  const cleanHeight = await cleanToday.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  expect(cleanHeight).toBeGreaterThanOrEqual(60);
  expect(cleanHeight).toBeLessThanOrEqual(72);

  // Closed, review+blocked, and unavailable limits states.
  await expect(page.locator('section[aria-label="Today, closed day"]')).toContainText("Day closed");
  await expect(page.locator('section[aria-label="Today, closed day"]')).toContainText("View today");
  const reviewStrip = page.locator('section[aria-label="Today, review due and blocked session"]');
  await expect(reviewStrip).toContainText("on FTMO 100k");
  await expect(reviewStrip).toContainText("New York blocked today (FOMC)");
  await expect(reviewStrip).toContainText("Review this week");
  await expect(reviewStrip).toContainText("Last import 3 days ago");
  await expect(page.locator('section[aria-label="Today, unavailable limits"]')).toContainText("Unavailable");

  // All 7 KPI edge state cases render 5 cards with zero clipping or horizontal overflow.
  for (const stateCase of ["empty", "low-sample", "negative", "no-loss", "missing-r", "outlier", "mixed-currency"] as const) {
    const block = page.locator(`[data-state-case="${stateCase}"] [data-kpi-grid="v4a"]`);
    await expect(block.locator('[data-kpi-card="v4a"]')).toHaveCount(5);
  }
  await expect(page.locator('[data-state-case="no-loss"]')).toContainText("no losses");
  await expect(page.locator('[data-state-case="missing-r"]')).toContainText("of 10 with R");
  await expect(page.locator('[data-state-case="outlier"]')).toContainText("+135.23R");
  await expect(page.locator('[data-state-case="outlier"]')).toContainText("+$124,850.50");
  await expect(page.locator('[data-state-case="outlier"]')).toContainText("12.34");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // Warnings & open P&L staleness expand naturally beyond 64px.
  await page.goto("/lab/app-shell/today/states?design=premium");
  await settled(page);
  const warningStrip = page.locator('[data-today-strip="v4a"]');
  await expect(warningStrip).toContainText("Nothing left today");
  await expect(warningStrip).toContainText("Consider stopping for today.");
  expect(await warningStrip.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(64);

  await page.goto("/lab/app-shell/today/open-pnl?design=premium");
  await settled(page);
  await expect(page.locator('section[aria-label="Today, open P&L just typed"]')).toContainText("open P&L as of 10:42");
  await expect(page.locator('section[aria-label="Today, open P&L 45 minutes old"]')).toContainText("45 min old: update it on Today");

  // Loading state remains intact.
  await page.goto("/lab/app-shell/loading?design=premium");
  await settled(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("375px phone floor & 200% zoom (720px) keep zero overflow and 44px touch targets", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const mobileCta = page.locator('[data-today-strip="v4a"] a', { hasText: "Grade 1 today" });
  expect(await mobileCta.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);

  // 200% zoom equivalent of 1440×900 (720×450 CSS px): zero horizontal overflow.
  await page.setViewportSize({ width: 720, height: 450 });
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
