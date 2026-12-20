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

  // Calendar day link preserves Day jump href (with ?design=premium for S2A->S2B) & updates inspection readout
  const calLink = page.locator('[data-trades-calendar="s2a"] [data-calendar-day-link="2026-11-17"]');
  await expect(calLink).toHaveAttribute("href", /\/lab\/app-shell\/trades\/day\?design=premium#day-2026-11-17$/);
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
  await expect(weeks).toHaveCount(4);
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

  // 2. Premium lab Trades Day (S2B active on Day, Week-only S2A markers stay isolated)
  await openWeek(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 1440, height: 900 });
  await expect(page.locator('[data-trades-week-shell="s2a"]')).toHaveCount(0);
  await expect(page.locator('[data-week-card="s2a"]')).toHaveCount(0);
  await expect(page.locator('[data-trades-week-records="s2a"]')).toHaveCount(0);
  await expect(page.locator('[data-trades-day-shell="s2b"]')).toHaveCount(1);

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

/* -------------------------- Codex review regression coverage -------------------------- */

test("Codex P1: Calendar inspection synchronises with explicit day selection, hover/focus departure and month navigation", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 1440, height: 900 });
  const readout = page.locator('[data-trades-calendar-readout="s2a"]');
  const cal17 = page.locator('[data-trades-calendar="s2a"] [data-calendar-day-link="2026-11-17"]');
  const tile18 = page.locator('[data-week-day-tile="2026-11-18"]');
  const tile19 = page.locator('[data-week-day-tile="2026-11-19"]');

  // 1. Hover 17 Nov (+3.94R), move away and select 18 Nov (−1.06R)
  await cal17.hover();
  await expect(readout).toContainText("17 Nov 2026");
  await expect(readout).toContainText("+3.94R");
  await expect(readout).toContainText("1 trade");

  await tile18.click();
  await expect(tile18).toHaveAttribute("aria-pressed", "true");
  await expect(readout).toContainText("18 Nov 2026");
  await expect(readout).toContainText("−1.06R");
  await expect(readout).toContainText("1 trade");

  // 2. Hover 17 Nov temporarily while 18 Nov is selected, then depart pointer -> restores 18 Nov
  await cal17.hover();
  await expect(readout).toContainText("17 Nov 2026");
  await expect(readout).toContainText("+3.94R");
  await page.mouse.move(10, 10);
  await expect(readout).toContainText("18 Nov 2026");
  await expect(readout).toContainText("−1.06R");

  // 3. Keyboard focus 17 Nov, then select 19 Nov (+1.95R)
  await cal17.focus();
  await expect(readout).toContainText("17 Nov 2026");
  await tile19.click();
  await expect(readout).toContainText("19 Nov 2026");
  await expect(readout).toContainText("+1.95R");

  // 4. Deselecting 19 Nov clears readout back to idle prompt
  await tile19.click();
  await expect(tile19).toHaveAttribute("aria-pressed", "false");
  await expect(readout).toContainText("Select a traded day to inspect its result.");

  // 5. Month navigation clears incompatible out-of-month readout (multi-month fixture)
  await openWeek(page, "/lab/app-shell/trades/week-states?design=premium", "midnight", { width: 1440, height: 900 });
  const stateReadout = page.locator('[data-trades-calendar-readout="s2a"]');
  await page.locator('[data-week-day-tile="2026-11-23"]').click();
  await expect(stateReadout).toContainText("23 Nov 2026");
  await expect(stateReadout).toContainText("+4.12R");

  await page.locator('[data-trades-calendar="s2a"]').getByRole("button", { name: "Previous month" }).click();
  await expect(page.locator("#mini-calendar")).toContainText("October 2026");
  await expect(stateReadout).not.toContainText("23 Nov 2026");
  await expect(stateReadout).toContainText("Select a traded day to inspect its result.");
});

test("Codex P2: coarse-pointer Calendar targets >= 44x44px with zero overlap across all 16 viewports and exact 719/720px rail transition", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: false });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("theme", "midnight"));
  await page.emulateMedia({ reducedMotion: "reduce" });

  // Measure across all 16 required widths + exact 751/752px (719/720px container) transition boundary
  for (const width of [375, 390, 400, 414, 430, 632, 640, 675, 700, 719, 720, 751, 752, 820, 1024, 1280, 1440] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/lab/app-shell/trades/week?design=premium");
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    await settled(page);
    await assertNoHorizontalOverflow(page, `coarse ${width}px`);

    const cal = page.locator('[data-trades-calendar="s2a"]');
    await assertTouchTargets(cal.locator("[data-calendar-day-link]"), `coarse ${width}px calendar days`);
    // Only enabled month-navigation buttons are tested here (single-month fixture disables Prev/Next)
    const enabledNav = cal.locator("button:not([disabled])");
    if ((await enabledNav.count()) > 0) {
      await assertTouchTargets(enabledNav, `coarse ${width}px calendar nav buttons`);
    }
  }

  // Multi-month fixture verifies enabled Previous/Next month buttons are also >= 44x44px on coarse pointer
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/lab/app-shell/trades/week-states?design=premium");
  await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
  await expect(page.locator('[data-trades-calendar="s2a"]')).toBeVisible();
  await settled(page);
  await assertTouchTargets(
    page.locator('[data-trades-calendar="s2a"] button:not([disabled])'),
    "coarse 375px enabled calendar nav",
  );

  await context.close();
});

for (const theme of THEMES) {
  test(`Calendar restoration: original pre-S2A underlined typographic treatment in ${theme}`, async ({ page }) => {
    await openWeek(page, "/lab/app-shell/trades/week?design=premium", theme, { width: 1440, height: 900 });
    const cal = page.locator('[data-trades-calendar="s2a"]');

    // Win (17 Nov): solid 2px underline, laurel colour, transparent background (no heatmap fill), 28x28px fine desktop
    const winLink = cal.locator('[data-calendar-day-link="2026-11-17"]');
    const winStyles = await winLink.evaluate((el) => {
      const cs = getComputedStyle(el);
      const tdCs = getComputedStyle(el.closest("td")!);
      const rect = el.getBoundingClientRect();
      return {
        textDecorationLine: cs.textDecorationLine,
        textDecorationStyle: cs.textDecorationStyle,
        textDecorationThickness: cs.textDecorationThickness,
        bg: cs.backgroundColor,
        tdBg: tdCs.backgroundColor,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    });
    expect(winStyles.textDecorationLine).toContain("underline");
    expect(winStyles.textDecorationStyle).toBe("solid");
    expect(winStyles.textDecorationThickness).toBe("2px");
    expect(winStyles.bg).toBe("rgba(0, 0, 0, 0)");
    expect(winStyles.tdBg).toBe("rgba(0, 0, 0, 0)");
    expect(winStyles.width).toBe(28);
    expect(winStyles.height).toBe(28);

    // Loss (18 Nov): dashed 2px underline, no heatmap fill
    const lossStyles = await cal.locator('[data-calendar-day-link="2026-11-18"]').evaluate((el) => ({
      style: getComputedStyle(el).textDecorationStyle,
      thickness: getComputedStyle(el).textDecorationThickness,
      tdBg: getComputedStyle(el.closest("td")!).backgroundColor,
    }));
    expect(lossStyles.style).toBe("dashed");
    expect(lossStyles.thickness).toBe("2px");
    expect(lossStyles.tdBg).toBe("rgba(0, 0, 0, 0)");

    // Breakeven (11 Nov): dotted 2px underline, no heatmap fill
    const beStyles = await cal.locator('[data-calendar-day-link="2026-11-11"]').evaluate((el) => ({
      style: getComputedStyle(el).textDecorationStyle,
      thickness: getComputedStyle(el).textDecorationThickness,
      tdBg: getComputedStyle(el.closest("td")!).backgroundColor,
    }));
    expect(beStyles.style).toBe("dotted");
    expect(beStyles.thickness).toBe("2px");
    expect(beStyles.tdBg).toBe("rgba(0, 0, 0, 0)");

    // Current day (19 Nov): aria-current="date" on td
    await expect(cal.locator('td[data-calendar-day="19"]')).toHaveAttribute("aria-current", "date");

    // Non-trading day (20 Nov): muted, not a link, no underline
    const nonTradingTd = cal.locator('td[data-calendar-day="20"]');
    await expect(nonTradingTd.locator("a")).toHaveCount(0);
    await expect(nonTradingTd).toContainText("20");

    // Missing-R day on week-states (25 Nov): dotted underline, neutral, no heatmap fill
    await openWeek(page, "/lab/app-shell/trades/week-states?design=premium", theme, { width: 1440, height: 900 });
    const missingRLink = page.locator('[data-trades-calendar="s2a"] [data-calendar-day-link="2026-11-25"]');
    const missingStyles = await missingRLink.evaluate((el) => ({
      style: getComputedStyle(el).textDecorationStyle,
      tdBg: getComputedStyle(el.closest("td")!).backgroundColor,
    }));
    expect(missingStyles.style).toBe("dotted");
    expect(missingStyles.tdBg).toBe("rgba(0, 0, 0, 0)");
  });
}

test("Codex P2: lab trade-detail and Grade links match exact trade identity, and synthetic edge fixtures render without misleading links", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 1440, height: 900 });
  const table = page.locator('[data-trades-week-table="s2a"]').first();
  await expect(table).toBeVisible();

  // 1. Primary fixture: 16 Nov EUR/USD -> /lab/app-shell/trade/16-nov (matches instrument & date)
  const firstTradeLink = table.locator("a[data-row-link]").nth(0);
  await expect(firstTradeLink).toHaveAttribute("href", "/lab/app-shell/trade/16-nov");
  await firstTradeLink.click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trade\/16-nov$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("EUR/USD");
  await expect(page.getByRole("main")).toContainText("16 Nov");

  // 2. Primary fixture: 17 Nov USD/CAD -> /lab/app-shell/trade/17-nov (distinct matching instrument & date)
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 1440, height: 900 });
  const secondTradeLink = page.locator('[data-trades-week-table="s2a"]').first().locator("a[data-row-link]").nth(1);
  await expect(secondTradeLink).toHaveAttribute("href", "/lab/app-shell/trade/17-nov");
  await secondTradeLink.click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trade\/17-nov$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("USD/CAD");
  await expect(page.getByRole("main")).toContainText("17 Nov");

  // 3. Primary fixture: 19 Nov Grade link -> /lab/grade/19-nov (matches instrument & date)
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 1440, height: 900 });
  const gradeLink = page.locator('[data-trades-week-table="s2a"]').first().getByRole("link", { name: "Grade" });
  await expect(gradeLink).toHaveAttribute("href", "/lab/grade/19-nov");
  await gradeLink.click();
  await expect(page).toHaveURL(/\/lab\/grade\/19-nov$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("EUR/USD");
  await expect(page.getByRole("main")).toContainText("19 Nov");

  // 4. Synthetic edge fixtures (week-states & week-mixed-currencies): no matching trade/grade fixture -> plain text, no misleading links
  for (const edgePath of ["/lab/app-shell/trades/week-states?design=premium", "/lab/app-shell/trades/week-mixed-currencies?design=premium"] as const) {
    await openWeek(page, edgePath, "midnight", { width: 1440, height: 900 });
    const edgeRecords = page.locator('[data-trades-week-records="s2a"]').first();
    await expect(edgeRecords).toContainText("US100.CASH");
    await expect(edgeRecords).toContainText("XAUUSD.PRO");
    await expect(edgeRecords.locator("a[data-row-link]")).toHaveCount(0);
    await expect(edgeRecords.getByRole("link", { name: "Grade" })).toHaveCount(0);
    // Clicking the synthetic row does not navigate to an unrelated trade
    await edgeRecords.locator('[data-trades-week-table="s2a"]').getByText("US100.CASH").click();
    await expect(page).toHaveURL(new RegExp(edgePath.replace("?", "\\?")));
  }
});

test("Codex P2: coarse-pointer record links (trade + Grade) >= 44x44px with zero overlap across 375–1440px", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: false });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("theme", "midnight"));
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const width of [375, 632, 675, 720, 752, 820, 1024, 1280, 1440] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/lab/app-shell/trades/week?design=premium");
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    await settled(page);
    await assertNoHorizontalOverflow(page, `coarse records ${width}px`);

    const records = page.locator('[data-trades-week-records="s2a"]').first();
    await assertTouchTargets(records.locator("a[data-row-link], a:has-text('Grade')"), `coarse ${width}px record links`);
  }

  await context.close();
});

test("Codex P2: intermediate widths retain all fields (including Side, Window, Execution) with zero internal table overflow", async ({ page }) => {
  for (const [width, expectTable] of [
    [640, false],
    [675, false],
    [820, false],
    [1024, false],
    [1440, true],
  ] as const) {
    await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width, height: 900 });
    await assertNoHorizontalOverflow(page, `records ${width}px`);

    const records = page.locator('[data-trades-week-records="s2a"]').first();
    if (expectTable) {
      const tableWrap = records.locator('[data-trades-week-table="s2a"]');
      await expect(tableWrap).toBeVisible();
      // Every single column header is visible (none dropped)
      for (const col of ["Opened", "Pair", "Side", "Model", "Window", "Rules kept", "Execution", "Net", "Net R"]) {
        await expect(tableWrap.getByRole("columnheader", { name: col, exact: true })).toBeVisible();
      }
      // Zero internal horizontal scroll on table container
      const innerOverflow = await tableWrap.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(
        innerOverflow.scrollWidth,
        `${width}px internal table scrollWidth (${innerOverflow.scrollWidth}) > clientWidth (${innerOverflow.clientWidth})`,
      ).toBeLessThanOrEqual(innerOverflow.clientWidth + 1);
    } else {
      const cards = records.locator('[data-trades-week-cards="s2a"]');
      await expect(cards).toBeVisible();
      // All fields including Side, Window, and Execution stars remain visible and accessible
      await expect(cards).toContainText("Long");
      await expect(cards).toContainText("12–1pm");
      await expect(cards).toContainText("Rules kept");
      await expect(cards).toContainText("Execution");
      await expect(cards.getByRole("img", { name: /stars, your execution rating/i }).first()).toBeVisible();
      // Zero internal horizontal overflow
      const cardOverflow = await cards.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(cardOverflow.scrollWidth).toBeLessThanOrEqual(cardOverflow.clientWidth + 1);
    }
  }
});

test("Codex P2: mobile 375px Grade anchor itself measures >= 44x44px alongside all record links", async ({ page }) => {
  await openWeek(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 375, height: 812 });
  const cards = page.locator('[data-trades-week-cards="s2a"]').first();
  await expect(cards).toBeVisible();

  // Check Grade anchor directly
  const gradeAnchor = cards.getByRole("link", { name: "Grade" });
  await expect(gradeAnchor).toBeVisible();
  await expect(gradeAnchor).toHaveAttribute("href", "/lab/grade/19-nov");
  const gradeBox = await gradeAnchor.boundingBox();
  expect(gradeBox?.width, `Grade anchor width ${gradeBox?.width}`).toBeGreaterThanOrEqual(44);
  expect(gradeBox?.height, `Grade anchor height ${gradeBox?.height}`).toBeGreaterThanOrEqual(44);

  // Check all trade links in the mobile cards
  await assertTouchTargets(cards.locator("a[data-row-link]"), "mobile 375px trade links");
});
