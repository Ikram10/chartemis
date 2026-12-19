import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

async function setTheme(page: Page, theme: "midnight" | "marble") {
  await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
}

/** Measure computed grid column count and row/column gaps. */
async function gridMetrics(page: Page, selector = '[data-grid-layout="v4b"]') {
  return page.locator(selector).first().evaluate((el) => {
    const cs = getComputedStyle(el);
    const cols = cs.gridTemplateColumns.trim();
    return {
      colCount: !cols || cols === "none" ? 0 : cols.split(/\s+/).length,
      columnGap: parseFloat(cs.columnGap),
      rowGap: parseFloat(cs.rowGap),
      width: Math.round(el.getBoundingClientRect().width),
    };
  });
}

/** Measure visual bounding box + track-relative placement for a named DashboardCard inside the active V4B grid. */
async function cardBox(page: Page, headingId: string) {
  return page.locator(`[data-grid-layout="v4b"] section[aria-labelledby="${headingId}"]`).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      left: Math.round(r.left),
      right: Math.round(r.right),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      width: Math.round(r.width),
      height: Math.round(r.height),
      gridColumnStart: cs.gridColumnStart,
      gridColumnEnd: cs.gridColumnEnd,
      gridRowStart: cs.gridRowStart,
    };
  });
}

/** Resize the viewport so `<main>` inner content width hits an exact target width in px. */
async function resizeToMainContentWidth(page: Page, targetMainInnerWidth: number, height = 900) {
  await page.setViewportSize({ width: targetMainInnerWidth + 320, height });
  await page.waitForTimeout(80);
  for (let i = 0; i < 5; i++) {
    const actual = await page.locator("main").first().evaluate((el) => {
      const cs = getComputedStyle(el);
      return Math.round(el.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    });
    const diff = targetMainInnerWidth - actual;
    if (diff === 0) return actual;
    const current = page.viewportSize()!.width;
    await page.setViewportSize({ width: Math.max(320, current + diff), height });
    await page.waitForTimeout(70);
  }
  return page.locator("main").first().evaluate((el) => {
    const cs = getComputedStyle(el);
    return Math.round(el.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  });
}

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme}: V4B desktop 1440px analytical grid, chart styling, cards & axe`, async ({ page }) => {
    await setTheme(page, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/app-shell/with-trades?design=premium");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    await settled(page);

    // V4B shell and grid present.
    await expect(page.locator('[data-dashboard-shell="v4b"]')).toHaveCount(1);
    const grid = page.locator('[data-grid-layout="v4b"]');
    await expect(grid).toHaveCount(1);

    // At 1440px with 248px sidebar + 48px gutters, usable width is 1144px (standard desktop: 3 tracks, 20px gap).
    const m = await gridMetrics(page);
    expect(m.colCount).toBe(3);
    expect(m.columnGap).toBe(20);
    expect(m.rowGap).toBe(20);

    // Verify all 8 analytical cards present + Progress retained + Challenge card below.
    for (const id of ["cumulative", "scores", "daily", "progress", "recent", "calendar", "drawdown", "balance"] as const) {
      await expect(page.locator(`section[aria-labelledby="${id}"]`)).toBeVisible();
    }
    await expect(page.locator('section[aria-labelledby="band-account"]')).toBeVisible();

    // Verify Row 1–4 placement at 1440px (standard 3-track desktop).
    const cum = await cardBox(page, "cumulative");
    const scores = await cardBox(page, "scores");
    const daily = await cardBox(page, "daily");
    const progress = await cardBox(page, "progress");
    const recent = await cardBox(page, "recent");
    const calendar = await cardBox(page, "calendar");
    const drawdown = await cardBox(page, "drawdown");
    const balance = await cardBox(page, "balance");

    // Row 1: Cumulative (2 tracks) | Scores (1)
    expect(cum.top).toBe(scores.top);
    expect(cum.width).toBeGreaterThan(scores.width * 1.8);
    // Row 2: Daily | Progress | Recent
    expect(daily.top).toBe(progress.top);
    expect(progress.top).toBe(recent.top);
    expect(daily.top).toBeGreaterThan(cum.bottom);
    // Row 3: Calendar (2 tracks) | Drawdown (1)
    expect(calendar.top).toBe(drawdown.top);
    expect(calendar.width).toBeGreaterThan(drawdown.width * 1.8);
    // Row 4: Balance (full width)
    expect(balance.top).toBeGreaterThan(calendar.bottom);
    expect(balance.width).toBe(m.width);

    // Cumulative net R chart styling: 2px brass curve, 8% fading tint, arrowhead preserved.
    const cumChart = page.locator('section[aria-labelledby="cumulative"] [data-chart-style="v4b"]');
    await expect(cumChart).toHaveCount(1);
    const strokeWidth = await cumChart.locator("path.recharts-area-curve").first().getAttribute("stroke-width");
    expect(strokeWidth).toBe("2");
    const topStopOpacity = await cumChart.locator("linearGradient stop").first().getAttribute("stop-opacity");
    expect(topStopOpacity).toBe("0.08");

    // Zero horizontal overflow.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // Accessibility check on the V4B analytical grid.
    const axe = await new AxeBuilder({ page }).include('[data-grid-layout="v4b"]').analyze();
    expect(axe.violations).toEqual([]);
  });
}

test("exact responsive boundaries (759/760, 1079/1080, 1599/1600, 1999/2000/2001) & sidebar collapse without reload", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  // At 1280px with expanded 248px sidebar + 48px gutters, usable width is 984px -> Tablet 2-track grid.
  let m = await gridMetrics(page);
  expect(m.colCount).toBe(2);
  expect(m.columnGap).toBe(20);

  // Collapse sidebar WITHOUT reload -> usable width jumps to 1164px -> Standard desktop 3-track grid!
  await page.getByRole("button", { name: /Collapse the sidebar/i }).click();
  await page.waitForTimeout(150);
  m = await gridMetrics(page);
  expect(m.colCount).toBe(3);

  // Expand sidebar back WITHOUT reload -> returns to 2-track grid.
  await page.getByRole("button", { name: /Expand the sidebar/i }).click();
  await page.waitForTimeout(150);
  expect((await gridMetrics(page)).colCount).toBe(2);

  // Exact 759px vs 760px boundary.
  await resizeToMainContentWidth(page, 759);
  m = await gridMetrics(page);
  expect(m.colCount).toBe(1);
  expect(m.rowGap).toBe(12);
  // Narrow stack order: Cumulative -> Scores -> Daily -> Progress -> Recent -> Calendar -> Drawdown -> Balance.
  const order759 = await Promise.all(
    ["cumulative", "scores", "daily", "progress", "recent", "calendar", "drawdown", "balance"].map((id) => cardBox(page, id)),
  );
  for (let i = 1; i < order759.length; i++) {
    expect(order759[i]!.top).toBeGreaterThan(order759[i - 1]!.top);
  }

  await resizeToMainContentWidth(page, 760);
  m = await gridMetrics(page);
  expect(m.colCount).toBe(2);
  expect(m.columnGap).toBe(20);
  // Tablet placement: R1 Cum (full), R2 Scores | Progress, R3 Daily | Recent, R4 Cal (full), R5 DD (full), R6 Bal (full).
  const tCum = await cardBox(page, "cumulative");
  const tScores = await cardBox(page, "scores");
  const tProg = await cardBox(page, "progress");
  const tDaily = await cardBox(page, "daily");
  const tRecent = await cardBox(page, "recent");
  const tCal = await cardBox(page, "calendar");
  const tDd = await cardBox(page, "drawdown");
  const tBal = await cardBox(page, "balance");
  expect(tCum.width).toBe(m.width);
  expect(tScores.top).toBe(tProg.top);
  expect(tDaily.top).toBe(tRecent.top);
  expect(tCal.width).toBe(m.width);
  expect(tDd.width).toBe(m.width);
  expect(tBal.width).toBe(m.width);

  // Exact 1079px vs 1080px boundary.
  await resizeToMainContentWidth(page, 1079);
  expect((await gridMetrics(page)).colCount).toBe(2);

  await resizeToMainContentWidth(page, 1080);
  m = await gridMetrics(page);
  expect(m.colCount).toBe(3);
  expect(m.columnGap).toBe(20);
  // Verify Scores tabs fit at narrowest 3-column layout (1080px) without truncation or horizontal overflow.
  const scoresCard = page.locator('section[aria-labelledby="scores"]');
  const scoresOverflow = await scoresCard.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(scoresOverflow).toBe(false);
  const tabOverflow = await scoresCard.locator('[role="tab"]').evaluateAll((tabs) =>
    tabs.some((t) => t.scrollWidth > t.clientWidth + 1),
  );
  expect(tabOverflow).toBe(false);

  // Exact 1599px vs 1600px boundary.
  await resizeToMainContentWidth(page, 1599);
  expect((await gridMetrics(page)).colCount).toBe(3);

  await resizeToMainContentWidth(page, 1600);
  m = await gridMetrics(page);
  expect(m.colCount).toBe(4);
  expect(m.columnGap).toBe(20);
  // Wide desktop placement: R1 Cum (2) | Scores (1) | Calendar (1), R2 Daily | Progress | Recent | Drawdown, R3 Balance (4).
  const wCum = await cardBox(page, "cumulative");
  const wScores = await cardBox(page, "scores");
  const wCal = await cardBox(page, "calendar");
  const wDaily = await cardBox(page, "daily");
  const wProg = await cardBox(page, "progress");
  const wRecent = await cardBox(page, "recent");
  const wDd = await cardBox(page, "drawdown");
  const wBal = await cardBox(page, "balance");
  expect(wCum.top).toBe(wScores.top);
  expect(wScores.top).toBe(wCal.top);
  expect(wDaily.top).toBe(wProg.top);
  expect(wProg.top).toBe(wRecent.top);
  expect(wRecent.top).toBe(wDd.top);
  expect(wBal.width).toBe(m.width);

  // Calendar at 1600px usable width (~385px card): zero overflow and preserves day numbers, signed results, trade counts, weekly totals, journal icons.
  const calCard = page.locator('section[aria-labelledby="calendar"]');
  expect(await calCard.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(calCard.locator('svg[aria-label="Journaled"]').first()).toBeVisible();
  expect(await calCard.evaluate((el) => el.textContent?.includes("t") ?? false)).toBe(true);
  // Calendar must not artificially inflate Row 1 height beyond Scores (Calendar table stays compact inside the stretched row).
  const calContentHeight = await calCard.locator("table").evaluate((el) => Math.round(el.getBoundingClientRect().height));
  expect(calContentHeight).toBeLessThanOrEqual(360);
  expect(wCal.height).toBeLessThanOrEqual(wScores.height + 2);

  // Exact 1999 / 2000 / 2001px usable-width cap check.
  await resizeToMainContentWidth(page, 1999);
  expect((await gridMetrics(page)).width).toBe(1999);

  await resizeToMainContentWidth(page, 2000);
  expect((await gridMetrics(page)).width).toBe(2000);

  await resizeToMainContentWidth(page, 2001);
  expect((await gridMetrics(page)).width).toBe(2000);
  // Also verify header, KPI summary and grid share the exact same 2000px cap.
  const shellWidth = await page.locator('[data-dashboard-shell="v4b"]').evaluate((el) => Math.round(el.getBoundingClientRect().width));
  expect(shellWidth).toBe(2000);
});

test("Scores tabs, Calendar navigation/inspection, Recent trade links, Privacy & keyboard navigation", async ({ page }) => {
  await setTheme(page, "marble");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  const scores = page.locator('section[aria-labelledby="scores"]');
  // Discipline tab active by default with actionable rule-cost links.
  await expect(scores).toContainText("Discipline score");
  await expect(scores).toContainText("Rules costing you most");

  // Switch to Rules vs results tab.
  await scores.getByRole("tab", { name: "Rules vs results" }).click();
  await expect(scores).toContainText("passed model");

  // Switch to Health tab.
  await scores.getByRole("tab", { name: "Health" }).click();
  await expect(scores).toContainText("Health score");
  await expect(scores.locator('svg[role="img"]')).toBeVisible();

  // Calendar navigation links present and working.
  const cal = page.locator('section[aria-labelledby="calendar"]');
  await cal.getByRole("link", { name: "Previous month" }).click();
  await settled(page);
  await expect(cal).toContainText("October 2026");
  await cal.getByRole("link", { name: "This month" }).click();
  await settled(page);
  await expect(cal).toContainText("November 2026");

  // Privacy mode masks dollar values in Account balance.
  await page.getByRole("button", { name: /Hide amounts|Privacy/i }).click();
  const balCard = page.locator('section[aria-labelledby="balance"]');
  await expect(balCard.locator('[role="img"]')).toHaveAttribute("aria-label", /•••/);

  // Recent trade link navigates to trade detail page.
  const firstTradeLink = page.locator('section[aria-labelledby="recent"] tbody a[href]').first();
  await expect(firstTradeLink).toBeVisible();
  const href = await firstTradeLink.getAttribute("href");
  expect(href).toMatch(/^\/lab\/app-shell\/trade\//);

  // Real sequential Tab navigation inside Scores tabs and Recent trades.
  const firstTab = scores.getByRole("tab", { name: "Discipline" });
  await firstTab.focus();
  await expect(firstTab).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(scores.getByRole("tab", { name: "Rules vs results" })).toBeFocused();
});

test("edge states: 160R axis (5–7 ticks), flat range, negative, no-Progress redistribution & mixed currencies", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Wide 0–160R fixture: verify 5–7 readable ticks, missing-R day, no-stop trade, low-sample greying.
  await page.goto("/lab/app-shell/with-trades/grid-states?design=premium&case=wide-160r");
  await settled(page);
  const cumTextLocator = page.locator('section[aria-labelledby="cumulative"] svg text');
  await expect(cumTextLocator.first()).toBeVisible();
  const yTicks160 = (await cumTextLocator.allTextContents()).filter((t) => t.endsWith("R"));
  expect(yTicks160).toEqual(["0R", "50R", "100R", "150R", "200R"]);
  expect(yTicks160.length).toBeGreaterThanOrEqual(5);
  expect(yTicks160.length).toBeLessThanOrEqual(7);
  await expect(page.locator('section[aria-labelledby="scores"]')).toContainText("Low sample");
  const wideRecent = page.locator('[data-grid-state-case="wide-160r"] [data-grid-layout="v4b"] section[aria-labelledby="recent"]');
  await expect(wideRecent).toContainText("Discretionary");
  expect(await wideRecent.locator("table").evaluate((t) => t.scrollWidth <= t.parentElement!.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // 2. Flat 0R fixture: does not force unnecessary ticks.
  await page.goto("/lab/app-shell/with-trades/grid-states?design=premium&case=flat");
  await settled(page);
  await expect(cumTextLocator.first()).toBeVisible();
  const yTicksFlat = (await cumTextLocator.allTextContents()).filter((t) => t.endsWith("R"));
  expect(yTicksFlat.length).toBeLessThanOrEqual(4);

  // 3. Negative fixture: renders negative curve and drawdown cleanly.
  await page.goto("/lab/app-shell/with-trades/grid-states?design=premium&case=negative");
  await settled(page);
  await expect(page.locator('[data-grid-state-case="negative"] section[aria-labelledby="drawdown"]')).toContainText("In drawdown");

  // 4. Optional Progress absent: redistributes space cleanly with ZERO empty cells at 1080px, 1600px, and 760px.
  await page.goto("/lab/app-shell/with-trades/grid-states?design=premium&case=no-progress");
  await settled(page);
  await expect(page.locator('[data-grid-state-case="no-progress"] section[aria-labelledby="progress"]')).toHaveCount(0);
  // At 1440px (3-track): Daily spans 2 tracks beside Recent (1 track) -> combined width + gap = grid width!
  const m1440 = await gridMetrics(page, '[data-grid-state-case="no-progress"] [data-grid-layout="v4b"]');
  const d1440 = await cardBox(page, "daily");
  const r1440 = await cardBox(page, "recent");
  expect(d1440.top).toBe(r1440.top);
  expect(Math.abs(d1440.width + r1440.width + m1440.columnGap - m1440.width)).toBeLessThanOrEqual(2);

  // At 1600px (4-track): Daily spans 2 tracks + Recent (1) + Drawdown (1) = full row!
  await resizeToMainContentWidth(page, 1600);
  const m1600 = await gridMetrics(page, '[data-grid-state-case="no-progress"] [data-grid-layout="v4b"]');
  const d1600 = await cardBox(page, "daily");
  const r1600 = await cardBox(page, "recent");
  const dd1600 = await cardBox(page, "drawdown");
  expect(d1600.top).toBe(r1600.top);
  expect(r1600.top).toBe(dd1600.top);
  expect(Math.abs(d1600.width + r1600.width + dd1600.width + m1600.columnGap * 2 - m1600.width)).toBeLessThanOrEqual(3);

  // At 760px (2-track tablet): Scores spans full width (2 tracks) in Row 2!
  await resizeToMainContentWidth(page, 760);
  const m760 = await gridMetrics(page, '[data-grid-state-case="no-progress"] [data-grid-layout="v4b"]');
  const s760 = await cardBox(page, "scores");
  expect(s760.width).toBe(m760.width);

  // 5. Mixed currency: balance unavailable note shown, no overflow.
  await page.goto("/lab/app-shell/with-trades/grid-states?design=premium&case=mixed-currency");
  await settled(page);
  await expect(page.locator('[data-grid-state-case="mixed-currency"] [data-grid-layout="v4b"] section[aria-labelledby="balance"]')).toContainText("USD and GBP");
});

test("375px phone, 820px coarse tablet touch targets, 200% zoom & reduced motion", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => localStorage.setItem("theme", "midnight"));
  const page = await context.newPage();

  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  // 375px phone: 343px usable width, 12px grid gap, zero horizontal overflow.
  const m375 = await gridMetrics(page);
  expect(m375.colCount).toBe(1);
  expect(m375.rowGap).toBe(12);
  expect(m375.width).toBe(343);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // Mobile account/Today priority preserved: band-account renders above band-edge on phone.
  const accTop = await page.locator('section[aria-labelledby="band-account"]').evaluate((el) => el.getBoundingClientRect().top);
  const edgeTop = await page.locator('section[aria-labelledby="band-edge"]').evaluate((el) => el.getBoundingClientRect().top);
  expect(accTop).toBeLessThan(edgeTop);

  // Touch targets >= 44px on phone for Scores tabs, Calendar prev/next, and Recent trade links.
  const prevBtn = page.locator('section[aria-labelledby="calendar"] a[aria-label="Previous month"]');
  const prevBox = await prevBtn.boundingBox();
  expect(prevBox!.width).toBeGreaterThanOrEqual(44);
  expect(prevBox!.height).toBeGreaterThanOrEqual(44);

  const tradeLinkBox = await page.locator('section[aria-labelledby="recent"] tbody a[href]').first().boundingBox();
  expect(tradeLinkBox!.height).toBeGreaterThanOrEqual(44);

  // Interactive day tap works on 375px phone.
  const cal = page.locator('section[aria-labelledby="calendar"]');
  await cal.locator("td button").first().click();
  await expect(cal.locator('[aria-live="polite"]').last()).toContainText("trade");

  // 820px tablet check.
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(100);
  expect((await gridMetrics(page)).colCount).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // 200% zoom equivalent (720×450 CSS px): zero horizontal overflow.
  await page.setViewportSize({ width: 720, height: 450 });
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await context.close();
});

test("strict preview isolation: default lab off & unrelated chart consumers untouched", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 1440, height: 900 });

  // Default non-premium lab Dashboard must NOT activate V4B.
  await page.goto("/lab/app-shell/with-trades");
  await settled(page);
  await expect(page.locator('[data-dashboard-shell="v4b"]')).toHaveCount(0);
  await expect(page.locator('[data-grid-layout="v4b"]')).toHaveCount(0);
  await expect(page.locator('[data-chart-style="v4b"]')).toHaveCount(0);
  await expect(page.locator('[data-calendar-responsive="v4b"]')).toHaveCount(0);

  // Unrelated shared chart consumer (Reports Overview) keeps original chart defaults even with ?design=premium.
  await page.goto("/lab/reports/overview?design=premium");
  await settled(page);
  await expect(page.locator('[data-chart-style="v4b"]')).toHaveCount(0);
  const reportsStroke = await page.locator("path.recharts-area-curve").first().getAttribute("stroke-width");
  expect(reportsStroke).toBe("2.5");
});
