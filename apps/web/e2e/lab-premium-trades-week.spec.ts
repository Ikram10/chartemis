import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { settled } from "./settled";

const THEMES = ["midnight", "marble"] as const;

async function openWeek(
  page: Page,
  path = "/lab/app-shell/trades/week?design=premium",
  theme: (typeof THEMES)[number] = "midnight",
  viewport: { width: number; height: number } = { width: 1440, height: 900 },
) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  if (path.includes("design=premium")) {
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
  }
  await expect(page.getByRole("heading", { level: 1, name: "Trades" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
}

/** Verify no horizontal overflow at the document level. */
async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `${label}: scrollWidth (${overflow.scrollWidth}) must not exceed clientWidth (${overflow.clientWidth})`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

/** Verify every visible matching interactive target is >= 44x44px and non-overlapping. */
async function assertTouchTargets(locator: Locator, label: string) {
  const boxes = await locator.evaluateAll((els) =>
    els
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          label: el.getAttribute("aria-label") ?? (el.textContent ?? "").trim(),
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      })
      .filter((b) => b.width > 0 && b.height > 0),
  );
  expect(boxes.length, `${label}: expected visible targets`).toBeGreaterThan(0);
  for (const b of boxes) {
    expect(b.width, `${label} "${b.label}" width ${b.width.toFixed(1)}px`).toBeGreaterThanOrEqual(44);
    expect(b.height, `${label} "${b.label}" height ${b.height.toFixed(1)}px`).toBeGreaterThanOrEqual(44);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlaps = a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
      expect(overlaps, `${label}: "${a.label}" and "${b.label}" overlap`).toBe(false);
    }
  }
}

/* ---------------------------------- Accessibility (Axe) ---------------------------------- */

for (const theme of THEMES) {
  test(`axe: zero violations on S2A Trades Week at 1440px (${theme})`, async ({ page }) => {
    await openWeek(page, "/lab/app-shell/trades/week?design=premium", theme, { width: 1440, height: 900 });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test(`axe: zero violations on S2A Trades Week at 375px (${theme})`, async ({ page }) => {
    await openWeek(page, "/lab/app-shell/trades/week?design=premium", theme, { width: 375, height: 812 });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test(`axe: zero violations on S2A mixed-market fixture (${theme})`, async ({ page }) => {
    await openWeek(page, "/lab/app-shell/trades/week-mixed?design=premium", theme, { width: 1440, height: 900 });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}

/* --------------------------- Financial regression & functionality --------------------------- */

test("financial regression: exact fixture weekly totals, unit switching, privacy, expansion and selection", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 1440, height: 900 });

  // Exact regression fixture totals
  const weeks = page.locator('article[data-week-card="s2a"]');
  await expect(weeks).toHaveCount(3);
  await expect(weeks.nth(0)).toContainText("16 – 20 Nov 2026");
  await expect(weeks.nth(0)).toContainText("+3.78R");
  await expect(weeks.nth(1)).toContainText("9 – 13 Nov 2026");
  await expect(weeks.nth(1)).toContainText("+3.03R");
  await expect(weeks.nth(2)).toContainText("2 – 6 Nov 2026");
  await expect(weeks.nth(2)).toContainText("+3.76R");
  await expect(page.locator('[data-trades-week-hero="s2a"]')).toContainText("+10.57R");

  // Active Week switch state & URL filter preservation
  const weekTab = page.locator('[data-trades-view-switch="s2a"]').getByRole("link", { name: "Week", exact: true });
  await expect(weekTab).toHaveAttribute("aria-current", "page");
  const dayTab = page.locator('[data-trades-view-switch="s2a"]').getByRole("link", { name: "Day", exact: true });
  await expect(dayTab).toHaveAttribute("href", /\/lab\/app-shell\/trades\/day\?.*design=premium/);

  // Weekly expansion and collapse keeps layout stable
  const firstDisclosure = weeks.nth(0).getByRole("button", { name: /16 – 20 Nov 2026/ });
  const firstTable = weeks.nth(0).locator('[data-trades-week-records="s2a"]');
  await expect(firstDisclosure).toHaveAttribute("aria-expanded", "true");
  await expect(firstTable).toBeVisible();
  await firstDisclosure.click();
  await expect(firstDisclosure).toHaveAttribute("aria-expanded", "false");
  await expect(firstTable).toBeHidden();
  await firstDisclosure.click();
  await expect(firstDisclosure).toHaveAttribute("aria-expanded", "true");
  await expect(firstTable).toBeVisible();

  // Selected day tile 2px outline
  const tile = weeks.nth(0).locator('[data-week-day-tile="2026-11-19"]');
  await expect(tile).toHaveAttribute("aria-current", "date");
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  const outlineWidth = await tile.evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth));
  expect(outlineWidth).toBeCloseTo(2, 0.5);

  // Calendar day link preserves Day jump href & updates inspection readout
  const calLink = page.locator('[data-trades-calendar="s2a"] [data-calendar-day-link="2026-11-17"]');
  await expect(calLink).toHaveAttribute("href", /\/lab\/app-shell\/trades\/day#day-2026-11-17$/);
  await calLink.focus();
  await expect(page.locator('[data-trades-calendar-readout="s2a"]')).toContainText("17 Nov 2026");

  // Discipline low-sample presentation
  await expect(page.getByRole("img", { name: "Discipline score, 16 – 20 Nov 2026: 93 out of 100" })).toBeVisible();
  await expect(weeks.nth(0).getByText("of 3 graded trades")).toBeVisible();
  await expect(weeks.nth(0).getByText("Low sample")).toBeVisible();

  // Unit switching: Currency & Privacy
  await page.getByRole("radio", { name: "Account currency" }).click();
  await expect(page.locator('[data-trades-week-hero="s2a"]')).toContainText("$10,554.45");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(page.locator('[data-trades-week-hero="s2a"]')).toContainText("+10.57R");
  await expect(weeks.nth(0)).not.toContainText("$220.35");
});

test("mixed-market fallback and edge states (losing, breakeven, missing R, 7-day, discretionary, ungraded, mixed currencies)", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week-mixed?design=premium", "midnight", { width: 1440, height: 900 });
  // Mixed-steps fixture disables pips radio with reason and never adds lots + contracts
  const pipsRadio = page.getByRole("radio", { name: /Gross pips, ticks or points/i });
  await expect(pipsRadio).toBeDisabled();
  await expect(page.locator('article[data-week-card="s2a"]').first()).toContainText("not added: its trades use contracts and lots");
  await assertNoHorizontalOverflow(page, "week-mixed 1440");

  // Edge states fixture
  await openWeek(page, "/lab/app-shell/trades/week-states?design=premium", "midnight", { width: 1440, height: 900 });
  const weeks = page.locator('article[data-week-card="s2a"]');
  await expect(weeks).toHaveCount(3);
  // 7-day week renders 7 day tiles
  await expect(weeks.nth(0).locator("[data-week-day-tile]")).toHaveCount(7);
  // Missing R trade shows No stop flag (never 0R)
  await expect(weeks.nth(0)).toContainText("No R");
  await expect(weeks.nth(0)).toContainText("US100.CASH");
  await expect(weeks.nth(0)).toContainText("XAUUSD.PRO");
  await expect(weeks.nth(0)).toContainText("Discretionary");
  // Losing week
  await expect(weeks.nth(1)).toContainText("−2.05R");
  // Breakeven week
  await expect(weeks.nth(2)).toContainText("+0.03R");
  await assertNoHorizontalOverflow(page, "week-states 1440");

  // Mixed currencies fixture
  await openWeek(page, "/lab/app-shell/trades/week-mixed-currencies?design=premium", "marble", { width: 1440, height: 900 });
  await expect(page.locator('[data-trades-week-hero="s2a"]')).toContainText("R");
  await assertNoHorizontalOverflow(page, "week-mixed-currencies 1440");
});

/* -------------------------- Geometry, gutters, 2880px cap & reflow -------------------------- */

test("desktop targets: 36px switch, 92px day tiles, 14px day figures, 280px rail, 36px header, 44px rows", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 1440, height: 900 });

  // 36px Day/Week/Table switch
  const switchBox = await page.locator('[data-trades-view-switch="s2a"]').boundingBox();
  expect(switchBox?.height).toBeGreaterThanOrEqual(35);
  expect(switchBox?.height).toBeLessThanOrEqual(37);

  // 280px Calendar rail
  const railBox = await page.locator('[data-trades-week-rail="s2a"]').boundingBox();
  expect(railBox?.width).toBeGreaterThanOrEqual(278);
  expect(railBox?.width).toBeLessThanOrEqual(282);

  // 92px day tile height & 14px result typography
  const tile = page.locator('[data-week-day-tile="2026-11-19"]');
  const tileBox = await tile.boundingBox();
  expect(tileBox?.height).toBeGreaterThanOrEqual(91);
  const resultFontSize = await tile.locator("span.text-sm").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(resultFontSize).toBeCloseTo(14, 0.5);

  // 36px raised table header & 44px desktop rows
  const theadRow = page.locator('[data-trades-week-records="s2a"] thead tr').first();
  const tbodyRow = page.locator('[data-trades-week-records="s2a"] tbody tr').first();
  const headerBox = await theadRow.boundingBox();
  const rowBox = await tbodyRow.boundingBox();
  expect(headerBox?.height).toBeGreaterThanOrEqual(35);
  expect(headerBox?.height).toBeLessThanOrEqual(38);
  expect(rowBox?.height).toBeGreaterThanOrEqual(43);
  expect(rowBox?.height).toBeLessThanOrEqual(46);

  // Sidebar collapse and expand without reload
  const cardBefore = await page.locator('article[data-week-card="s2a"]').first().boundingBox();
  await page.getByRole("button", { name: "Collapse the sidebar" }).click();
  await settled(page);
  const cardCollapsed = await page.locator('article[data-week-card="s2a"]').first().boundingBox();
  expect(cardCollapsed!.width).toBeGreaterThan(cardBefore!.width + 100);
  await page.getByRole("button", { name: "Expand the sidebar" }).click();
  await settled(page);
  const cardExpanded = await page.locator('article[data-week-card="s2a"]').first().boundingBox();
  expect(Math.abs(cardExpanded!.width - cardBefore!.width)).toBeLessThanOrEqual(4);
});

test("ultrawide 2880px cap, 2559/2560px gutter transition, and responsive viewports", async ({ page }) => {
  // 2559px -> 24px outer gutter; 2560px -> 32px outer gutter
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 2559, height: 1200 });
  const pad2559 = await page.evaluate(() => {
    const main = document.querySelector("main")!;
    const gutter = document.querySelector('[data-trades-week-gutter="s2a"]')!;
    return parseFloat(getComputedStyle(main).paddingLeft) + parseFloat(getComputedStyle(gutter).paddingLeft);
  });
  expect(pad2559).toBeCloseTo(24, 0.5);

  await page.setViewportSize({ width: 2560, height: 1200 });
  await settled(page);
  const pad2560 = await page.evaluate(() => {
    const main = document.querySelector("main")!;
    const gutter = document.querySelector('[data-trades-week-gutter="s2a"]')!;
    return parseFloat(getComputedStyle(main).paddingLeft) + parseFloat(getComputedStyle(gutter).paddingLeft);
  });
  expect(pad2560).toBeCloseTo(32, 0.5);

  // 3440px, 3600px, 5120px: max content width strictly 2880px and centred
  for (const w of [3440, 3600, 5120]) {
    await page.setViewportSize({ width: w, height: 1440 });
    await settled(page);
    await assertNoHorizontalOverflow(page, `ultrawide ${w}`);
    const metrics = await page.evaluate(() => {
      const shell = document.querySelector('[data-trades-week-shell="s2a"]')!.getBoundingClientRect();
      const gutter = document.querySelector('[data-trades-week-gutter="s2a"]')!.getBoundingClientRect();
      const leftMargin = shell.left - gutter.left;
      const rightMargin = gutter.right - shell.right;
      return { width: shell.width, leftMargin, rightMargin };
    });
    expect(metrics.width, `shell width at ${w}px`).toBeLessThanOrEqual(2880.5);
    expect(metrics.width, `shell width at ${w}px`).toBeGreaterThanOrEqual(2879);
    expect(Math.abs(metrics.leftMargin - metrics.rightMargin), `centred at ${w}px`).toBeLessThanOrEqual(2);
  }

  // Intermediate viewports: 375, 390, 400, 414, 430, 820, 1024, 1280, 1920
  for (const [w, h] of [
    [375, 812],
    [390, 844],
    [400, 844],
    [414, 896],
    [430, 932],
    [820, 1180],
    [1024, 768],
    [1280, 800],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await settled(page);
    await assertNoHorizontalOverflow(page, `viewport ${w}x${h}`);
  }
});

/* -------------------------- Mobile touch targets, drawer & zoom -------------------------- */

test("mobile 375px: 44px non-overlapping touch targets, labelled trade records, drawer focus restore", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 375, height: 812 });
  await assertNoHorizontalOverflow(page, "mobile 375");

  // 16px outer gutters
  const mainPad = await page.locator("main").evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
  expect(mainPad).toBeCloseTo(16, 0.5);

  // View switch >= 44px targets
  await assertTouchTargets(page.locator('[data-trades-view-switch="s2a"] a'), "mobile view switch");

  // Calendar day links >= 44px and non-overlapping
  await assertTouchTargets(page.locator('[data-trades-calendar="s2a"] [data-calendar-day-link]'), "mobile calendar days");

  // Mobile labelled trade records visible (no horizontal table scrolling)
  await expect(page.locator('[data-trades-week-records="s2a"] ul').first()).toBeVisible();
  await expect(page.locator('[data-trades-week-records="s2a"] table').first()).toBeHidden();

  // Mobile drawer open, Escape closes and restores focus to menu button
  const menuBtn = page.getByRole("button", { name: "Open the menu" });
  await menuBtn.click();
  await expect(page.locator("#app-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menuBtn).toBeFocused();
});

test("keyboard navigation (Tab / Shift+Tab / Enter / Space) and 200% zoom", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "marble", { width: 1440, height: 900 });

  // Focus first week disclosure and toggle with Enter & Space
  const firstDisclosure = page.locator('article[data-week-card="s2a"]').first().getByRole("button", { name: /16 – 20 Nov 2026/ });
  await firstDisclosure.focus();
  await expect(firstDisclosure).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(firstDisclosure).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Space");
  await expect(firstDisclosure).toHaveAttribute("aria-expanded", "true");

  // Tab to first day tile and select with Space
  await page.keyboard.press("Tab");
  const activeTag = await page.evaluate(() => document.activeElement?.getAttribute("data-week-day-tile"));
  expect(activeTag).toBeTruthy();
  await page.keyboard.press("Space");
  const pressed = await page.evaluate(() => document.activeElement?.getAttribute("aria-pressed"));
  expect(pressed).toBe("true");
  await page.keyboard.press("Shift+Tab");
  await expect(firstDisclosure).toBeFocused();

  // 200% zoom equivalent (720px CSS viewport)
  await page.setViewportSize({ width: 720, height: 450 });
  await settled(page);
  await assertNoHorizontalOverflow(page, "200% zoom (720px)");
});

/* --------------------------------- Strict lab-only isolation --------------------------------- */

test("isolation: S2A does not leak to non-premium Week, Day, Table, Dashboard, or Reports", async ({ page }) => {
  // 1. Default non-premium lab Trades Week
  await openWeek(page, "/lab/app-shell/trades/week", "midnight", { width: 1440, height: 900 });
  await expect(page.locator('[data-trades-week-shell="s2a"]')).toHaveCount(0);
  await expect(page.locator('[data-week-card="s2a"]')).toHaveCount(0);
  await expect(page.locator('[data-trades-calendar="s2a"]')).toHaveCount(0);

  // 2. Premium lab Trades Day
  await openWeek(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 1440, height: 900 });
  await expect(page.locator('[data-trades-week-shell="s2a"]')).toHaveCount(0);
  await expect(page.locator('[data-trades-view-switch="s2a"]')).toHaveCount(0);

  // 3. Premium lab Trades Table
  await openWeek(page, "/lab/app-shell/trades/table?design=premium", "midnight", { width: 1440, height: 900 });
  await expect(page.locator('[data-trades-week-shell="s2a"]')).toHaveCount(0);
  await expect(page.locator('[data-trades-week-records="s2a"]')).toHaveCount(0);

  // 4. Premium Dashboard untouched
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);
  await expect(page.locator('[data-dashboard-shell="v4b"]')).toHaveCount(1);
  await expect(page.locator('[data-trades-week-shell="s2a"]')).toHaveCount(0);

  // 5. Reports untouched
  await page.goto("/lab/app-shell/reports/overview?design=premium");
  await settled(page);
  await expect(page.locator('[data-trades-week-shell="s2a"]')).toHaveCount(0);
});
