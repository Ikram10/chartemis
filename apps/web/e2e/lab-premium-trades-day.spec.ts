import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "./test";

const THEMES = ["midnight", "marble"] as const;

async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await expect
    .poll(() => page.locator(".recharts-responsive-container:not(:has(svg))").count(), { timeout: 10_000 })
    .toBe(0);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

async function openDay(
  page: Page,
  url: string,
  theme: "midnight" | "marble" = "midnight",
  viewport?: { width: number; height: number },
  pointer?: "coarse" | "fine",
) {
  if (viewport) await page.setViewportSize(viewport);
  await page.emulateMedia({
    reducedMotion: "reduce",
    ...(pointer ? { pointer } : {}),
  });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await settled(page);
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${label}: horizontal overflow (${scrollWidth} > ${clientWidth})`).toBeLessThanOrEqual(clientWidth);
}

async function assertNoOverlappingBoxes(locator: Locator, label: string, minSize = 0) {
  const count = await locator.count();
  const boxes: { x: number; y: number; width: number; height: number; text: string }[] = [];
  for (let i = 0; i < count; i++) {
    const el = locator.nth(i);
    if (!(await el.isVisible())) continue;
    const box = await el.boundingBox();
    if (!box) continue;
    const text = ((await el.textContent()) ?? "").trim().slice(0, 24);
    if (minSize > 0) {
      expect(box.width, `${label} [${text}] width`).toBeGreaterThanOrEqual(minSize - 0.5);
      expect(box.height, `${label} [${text}] height`).toBeGreaterThanOrEqual(minSize - 0.5);
    }
    boxes.push({ ...box, text });
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(
        overlapX > 0.5 && overlapY > 0.5,
        `${label}: "${a.text}" overlaps "${b.text}" (${overlapX.toFixed(1)}×${overlapY.toFixed(1)}px)`,
      ).toBe(false);
    }
  }
}

/* ---------------------------------- Accessibility (axe) ---------------------------------- */

for (const theme of THEMES) {
  test(`axe: zero violations on S2B Trades Day at 1440px (${theme})`, async ({ page }) => {
    await openDay(page, "/lab/app-shell/trades/day?design=premium", theme, { width: 1440, height: 900 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });

  test(`axe: zero violations on S2B Trades Day at 375px (${theme})`, async ({ page }) => {
    await openDay(page, "/lab/app-shell/trades/day?design=premium", theme, { width: 375, height: 812 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });

  test(`axe: zero violations on S2B multi-trade day-states fixture (${theme})`, async ({ page }) => {
    await openDay(page, "/lab/app-shell/trades/day-states?design=premium", theme, { width: 1440, height: 900 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });
}

/* ------------------------------ Financial regression & expansion ------------------------------ */

test("financial regression: exact Day fixture totals, default expansion, collapsed summaries, units & privacy", async ({ page }) => {
  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 1440, height: 900 });

  // All-time hero
  const hero = page.locator('[data-trades-day-hero="s2b"]');
  await expect(hero).toContainText("+10.57R");
  await expect(hero).toContainText("12 trades");

  // 12 trading days, newest first
  const cards = page.locator('[data-day-card="s2b"]');
  await expect(cards).toHaveCount(12);

  const expectedDays = [
    { id: "day-2026-11-19", label: "Thu, 19 Nov 2026", net: "+1.95R" },
    { id: "day-2026-11-18", label: "Wed, 18 Nov 2026", net: "−1.06R" },
    { id: "day-2026-11-17", label: "Tue, 17 Nov 2026", net: "+3.94R" },
    { id: "day-2026-11-16", label: "Mon, 16 Nov 2026", net: "−1.05R" },
  ];
  for (let i = 0; i < expectedDays.length; i++) {
    const card = cards.nth(i);
    await expect(card).toHaveAttribute("id", expectedDays[i]!.id);
    await expect(card).toContainText(expectedDays[i]!.label);
    await expect(card).toContainText(expectedDays[i]!.net);
  }

  // Newest day expanded by default; others collapsed while keeping 8 daily stats visible
  await expect(cards.nth(0)).toHaveAttribute("data-expanded", "true");
  await expect(cards.nth(0).locator('[data-trades-day-table="s2b"]')).toBeVisible();
  await expect(cards.nth(1)).toHaveAttribute("data-expanded", "false");
  // One or two trades: no chart, their results are in the figures and rows.
  await expect(cards.nth(1).locator('[data-day-chart="s2b"]')).toHaveCount(0);
  await expect(cards.nth(1)).toContainText("Total trades");
  await expect(cards.nth(1)).toContainText("Gross P&L");
  await expect(cards.nth(1)).toContainText("Profit factor");
  await expect(cards.nth(1)).toContainText("Swap");

  // Independent disclosure: opening day 2 keeps day 1 open
  await cards.nth(1).getByRole("button", { name: "Wed, 18 Nov 2026", exact: true }).click();
  await expect(cards.nth(0)).toHaveAttribute("data-expanded", "true");
  await expect(cards.nth(1)).toHaveAttribute("data-expanded", "true");

  // Unit switching ($ -> % -> pips -> R) & Privacy masking
  await page.getByRole("radio", { name: "Account currency" }).click();
  await expect(hero).toContainText("+$10,554.45");
  await expect(cards.nth(0)).toContainText("+$1,950.00");

  await page.getByRole("radio", { name: "Percent" }).click();
  await expect(hero).toContainText("%");

  await page.getByRole("radio", { name: "Pips" }).click();
  await expect(hero).toContainText("pips");

  await page.getByRole("radio", { name: "R multiple" }).click();
  await expect(hero).toContainText("+10.57R");

  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(cards.nth(0)).not.toContainText("$50.00");
  await expect(hero).toContainText("+10.57R");
});

/* -------------------------- Desktop geometry & original Calendar -------------------------- */

test("desktop targets: 44px tabs, 160px intraday chart, 280px rail, 36px header, 44px rows", async ({ page }) => {
  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 1440, height: 900 });

  const viewSwitch = page.locator('[data-trades-view-switch="s2b"]');
  await expect(viewSwitch.getByRole("link", { name: "Day" })).toHaveAttribute("aria-current", "page");
  const switchBox = await viewSwitch.boundingBox();
  expect(switchBox?.height).toBeGreaterThanOrEqual(43);

  // 280px Calendar rail on right
  const railBox = await page.locator('[data-trades-day-rail="s2b"]').boundingBox();
  expect(railBox?.width).toBeCloseTo(280, 0);
  // 36px raised table header & 44px desktop rows
  const headerBox = await page.locator('[data-trades-day-table="s2b"] thead tr').first().boundingBox();
  expect(headerBox?.height).toBeCloseTo(36, 0);
  const rowBox = await page.locator('[data-trades-day-table="s2b"] tbody tr').first().boundingBox();
  expect(rowBox?.height).toBeGreaterThanOrEqual(43.5);
  expect(rowBox?.height).toBeLessThanOrEqual(46);

  // Day-specific opened="time" (HH:MM, no weekday prefix)
  const openedText = (await page.locator('[data-trades-day-table="s2b"] tbody tr').first().locator("td").first().textContent())?.trim() ?? "";
  expect(openedText).toMatch(/^\d{2}:\d{2}$/);

  // 160px intraday chart, from three trades up
  await openDay(page, "/lab/app-shell/trades/day-states?design=premium", "midnight", { width: 1440, height: 900 });
  const chartBox = await page.locator('[data-day-card="s2b"]').first().locator('[data-day-chart="s2b"] [role="img"]').boundingBox();
  expect(chartBox?.height).toBeCloseTo(160, 0);
});

for (const theme of THEMES) {
  test(`Calendar preservation: original pre-S2A underlined typographic treatment on Day (${theme})`, async ({ page }) => {
    await openDay(page, "/lab/app-shell/trades/day?design=premium", theme, { width: 1440, height: 900 });
    const cal = page.locator('[data-trades-calendar="s2b"]');
    await expect(cal).toBeVisible();

    const winLink = cal.locator('[data-calendar-day-link="2026-11-17"]');
    const lossLink = cal.locator('[data-calendar-day-link="2026-11-18"]');
    const beLink = cal.locator('[data-calendar-day-link="2026-11-11"]');

    const winStyle = await winLink.evaluate((el) => {
      const s = getComputedStyle(el);
      const tdBg = getComputedStyle(el.closest("td")!).backgroundColor;
      const r = el.getBoundingClientRect();
      return { line: s.textDecorationLine, style: s.textDecorationStyle, thickness: s.textDecorationThickness, bg: s.backgroundColor, tdBg, w: r.width, h: r.height };
    });
    expect(winStyle.line).toContain("underline");
    expect(winStyle.style).toBe("solid");
    expect(winStyle.thickness).toBe("2px");
    expect(winStyle.bg).toBe("rgba(0, 0, 0, 0)");
    expect(winStyle.tdBg).toBe("rgba(0, 0, 0, 0)");
    expect(Math.round(winStyle.w)).toBe(28);
    expect(Math.round(winStyle.h)).toBe(28);

    expect(await lossLink.evaluate((el) => getComputedStyle(el).textDecorationStyle)).toBe("dashed");
    expect(await beLink.evaluate((el) => getComputedStyle(el).textDecorationStyle)).toBe("dotted");
    await expect(cal.locator('td[data-calendar-day="19"]')).toHaveAttribute("aria-current", "date");
  });
}

/* --------------------- Multi-trade & edge-state fixture coverage --------------------- */

test("day-states & day-mixed-currencies: multi-trade curves, overnight, missing R, breakeven, open, mixed currencies", async ({ page }) => {
  await openDay(page, "/lab/app-shell/trades/day-states?design=premium", "midnight", { width: 1440, height: 900 });

  // Day 1 (29 Nov): drawdown -> recovery (+2.65R, 4 closed trades + 1 missed)
  const day1 = page.locator("#day-2026-11-29");
  await expect(day1).toContainText("+2.65R");
  await expect(day1).toContainText("4 trades");
  await expect(day1).toContainText("+1 missed");
  await expect(day1).toContainText("US100.CASH");
  await expect(day1).toContainText("XAUUSD.PRO");
  await expect(day1).toContainText("Discretionary");

  // Day 2 (28 Nov): positive start -> negative close (-1.85R)
  await expect(page.locator("#day-2026-11-28")).toContainText("−1.85R");
  // Day 3 (27 Nov): consistently profitable (+3.60R)
  await expect(page.locator("#day-2026-11-27")).toContainText("+3.60R");
  // Day 4 (26 Nov): overnight trade starts at 00:00
  await expect(page.locator("#day-2026-11-26")).toContainText("00:00");
  // Day 5 (25 Nov): both R and missing-R ("1 with R")
  await expect(page.locator("#day-2026-11-25")).toContainText("with R");
  // Day 6 (24 Nov): no valid R -> money curve fallback & neutral dotted Calendar date
  const day6Cal = page.locator('[data-trades-calendar="s2b"] [data-calendar-day-link="2026-11-24"]');
  expect(await day6Cal.evaluate((el) => getComputedStyle(el).textDecorationStyle)).toBe("dotted");
  // Day 7 (23 Nov): breakeven + mixed steps/units
  await expect(page.locator("#day-2026-11-23")).toContainText("+0.04R");
  await expect(page.locator("#day-2026-11-23")).toContainText("not added");
  // Day 8 (22 Nov): open position only -> "No closed trades"
  await expect(page.locator("#day-2026-11-22")).toContainText("No closed trades");

  // Synthetic rows render non-interactively (zero trade/Grade links redirecting to /sign-in)
  await expect(day1.locator('[data-trades-day-table="s2b"] a[data-row-link]')).toHaveCount(0);
  await expect(day1.locator('[data-trades-day-table="s2b"] a[href^="/trades/"]')).toHaveCount(0);

  // Calendar Previous/Next month navigation (Nov -> Oct -> Nov)
  const cal = page.locator('[data-trades-calendar="s2b"]');
  await cal.getByRole("button", { name: "Previous month" }).click();
  await expect(cal.locator("#mini-calendar")).toHaveText("October 2026");
  await cal.getByRole("button", { name: "Next month" }).click();
  await expect(cal.locator("#mini-calendar")).toHaveText("November 2026");

  // Mixed currencies disables % mode cleanly
  await openDay(page, "/lab/app-shell/trades/day-mixed-currencies?design=premium", "midnight", { width: 1440, height: 900 });
  await expect(page.getByRole("radio", { name: "Percent" })).toBeDisabled();
});

/* ------------------- Cross-view S2A -> S2B, Calendar jump & Insights ------------------- */

test("navigation: Week Calendar -> premium Day anchor, repeated Calendar clicks, Back/Forward, Insights & fixture links", async ({ page }) => {
  // 1. Cross-view S2A Week Calendar -> S2B Day preserves ?design=premium
  await openDay(page, "/lab/app-shell/trades/week?design=premium", "midnight", { width: 1440, height: 900 });
  const weekCal17 = page.locator('[data-trades-calendar="s2a"] [data-calendar-day-link="2026-11-17"]');
  await expect(weekCal17).toHaveAttribute("href", "/lab/app-shell/trades/day?design=premium#day-2026-11-17");
  await weekCal17.click();
  await page.waitForURL(/\/lab\/app-shell\/trades\/day\?design=premium#day-2026-11-17$/);
  await settled(page);

  await expect(page.locator('[data-trades-day-shell="s2b"]')).toHaveCount(1);
  const day17 = page.locator("#day-2026-11-17");
  await expect(day17).toHaveAttribute("data-expanded", "true");
  await expect(day17.getByRole("button", { name: "Tue, 17 Nov 2026", exact: true })).toBeFocused();

  // 2. Repeated Calendar click on already-active #day-2026-11-17 re-expands and re-focuses
  await day17.getByRole("button", { name: "Tue, 17 Nov 2026", exact: true }).click();
  await expect(day17).toHaveAttribute("data-expanded", "false");
  const dayCal17 = page.locator('[data-trades-calendar="s2b"] [data-calendar-day-link="2026-11-17"]');
  await dayCal17.click();
  await expect(day17).toHaveAttribute("data-expanded", "true");
  await expect(day17.getByRole("button", { name: "Tue, 17 Nov 2026", exact: true })).toBeFocused();

  // 3. Calendar inspection sync: hover 17 Nov, leave, click 18 Nov -> readout shows 18 Nov -1.06R
  const readout = page.locator('[data-trades-calendar-readout="s2b"]');
  await dayCal17.hover();
  await expect(readout).toContainText("17 Nov 2026");
  await expect(readout).toContainText("+3.94R");
  const dayCal18 = page.locator('[data-trades-calendar="s2b"] [data-calendar-day-link="2026-11-18"]');
  await dayCal18.click();
  await page.mouse.move(10, 10);
  await expect(readout).toContainText("18 Nov 2026");
  await expect(readout).toContainText("−1.06R");

  // 4. Browser Back restores #day-2026-11-17 focus & selection
  await page.goBack();
  await expect(page).toHaveURL(/#day-2026-11-17$/);
  await expect(dayCal17).toHaveAttribute("data-selected", "true");

  // 5. Insights button opens popover without toggling day card, and Escape restores focus
  const day18 = page.locator("#day-2026-11-18");
  const wasExpanded = await day18.getAttribute("data-expanded");
  const insightsBtn = day18.locator('[data-day-insights="s2b"]');
  await insightsBtn.click();
  await expect(page.getByText("Insights · Wed, 18 Nov 2026")).toBeVisible();
  await expect(day18).toHaveAttribute("data-expanded", wasExpanded!);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Insights · Wed, 18 Nov 2026")).toBeHidden();
  await expect(insightsBtn).toBeFocused();

  // 6. Primary fixture trade-detail and Grade links match exact identity
  const day19 = page.locator("#day-2026-11-19");
  await day19.locator('[data-trades-day-table="s2b"] a[data-row-link]').first().click();
  await page.waitForURL(/\/lab\/app-shell\/trade\/19-nov$/);
  await expect(page.getByRole("main")).toContainText("EUR/USD");

  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 1440, height: 900 });
  await page.locator('#day-2026-11-19 [data-trades-day-table="s2b"] a[href="/lab/grade/19-nov"]').click();
  await page.waitForURL(/\/lab\/grade\/19-nov$/);
  await expect(page.getByRole("main")).toContainText("EUR/USD");
});

/* ------------------- Ultrawide 2880px cap, gutters & sidebar reflow ------------------- */

test("ultrawide 2880px cap, 2559/2560px gutter transition, sidebar reflow & intermediate-width records", async ({ page }) => {
  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 2559, height: 1200 });
  const gutter = page.locator('[data-trades-day-gutter="s2b"]');
  const shell = page.locator('[data-trades-day-shell="s2b"]');
  expect(await gutter.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft))).toBe(0);

  await page.setViewportSize({ width: 2560, height: 1200 });
  await settled(page);
  expect(await gutter.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft))).toBe(8);
  await assertNoHorizontalOverflow(page, "2560px");

  // 3600px: capped at 2880px and centred
  await page.setViewportSize({ width: 3600, height: 1500 });
  await settled(page);
  const shellBox = await shell.boundingBox();
  expect(shellBox?.width).toBeLessThanOrEqual(2880.5);
  await assertNoHorizontalOverflow(page, "3600px");

  // Sidebar expand/collapse at 1280px without reload
  await page.setViewportSize({ width: 1280, height: 900 });
  await settled(page);
  const collapseBtn = page.getByRole("button", { name: /Collapse the sidebar|Expand the sidebar/i }).first();
  const beforeW = (await shell.boundingBox())!.width;
  await collapseBtn.click();
  await settled(page);
  const afterW = (await shell.boundingBox())!.width;
  expect(Math.abs(afterW - beforeW)).toBeGreaterThan(80);
  await assertNoHorizontalOverflow(page, "1280px toggled sidebar");

  // Intermediate widths: all 9 fields accessible with 0px internal table overflow
  for (const width of [375, 640, 675, 720, 820, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await settled(page);
    await assertNoHorizontalOverflow(page, `width ${width}`);
    const day19 = page.locator("#day-2026-11-19");
    const cardsVisible = await day19.locator('[data-trades-day-cards="s2b"]').isVisible();
    const tableVisible = await day19.locator('[data-trades-day-table="s2b"]').isVisible();
    expect(cardsVisible !== tableVisible, `width ${width}: exactly one of cards/table visible`).toBe(true);
    if (tableVisible) {
      const overflow = await day19.locator('[data-trades-day-table="s2b"]').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow, `width ${width}: internal table overflow`).toBeLessThanOrEqual(0);
    } else {
      await expect(day19.locator('[data-trades-day-cards="s2b"]')).toContainText("Window");
      await expect(day19.locator('[data-trades-day-cards="s2b"]')).toContainText("Execution");
    }
  }
});

/* ---------------- Coarse-pointer touch targets across all 17 viewports ---------------- */

test("coarse-pointer touch targets >= 44x44px with zero overlap across all 17 viewports", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: false });
  const page = await context.newPage();
  await openDay(page, "/lab/app-shell/trades/day-states?design=premium", "midnight", { width: 375, height: 812 });
  await expect(page.locator('[data-trades-calendar="s2b"]')).toBeVisible();

  const widths = [375, 390, 400, 414, 430, 632, 640, 675, 700, 719, 720, 751, 752, 820, 1024, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await settled(page);
    await assertNoHorizontalOverflow(page, `coarse ${width}px`);
    await assertNoOverlappingBoxes(
      page.locator('[data-trades-calendar="s2b"] a[data-calendar-day-link], [data-trades-calendar="s2b"] button:not([disabled])'),
      `Calendar coarse ${width}px`,
      44,
    );
    await assertNoOverlappingBoxes(
      page.locator('[data-trades-view-switch="s2b"] a'),
      `View switch coarse ${width}px`,
      44,
    );
  }

  // Primary Day fixture: verify Day disclosure, Insights, instrument link, and Grade link >= 44x44px on coarse 375px & 1440px
  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 375, height: 812 });
  for (const width of [375, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await settled(page);
    const day19 = page.locator("#day-2026-11-19");
    const day18 = page.locator("#day-2026-11-18");
    const disclosureBox = await day19.getByRole("button", { name: "Thu, 19 Nov 2026", exact: true }).boundingBox();
    expect(disclosureBox?.height, `disclosure height ${width}`).toBeGreaterThanOrEqual(43.5);
    const insightsBox = await day18.locator('[data-day-insights="s2b"]').boundingBox();
    expect(insightsBox?.width, `insights width ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(insightsBox?.height, `insights height ${width}`).toBeGreaterThanOrEqual(43.5);
    await assertNoOverlappingBoxes(
      day19.locator('[data-trades-day-records="s2b"] a'),
      `Day record links coarse ${width}px`,
      44,
    );
  }

  await context.close();
});

/* ----------------------- Keyboard, 200% zoom, mobile drawer & isolation ----------------------- */

test("keyboard navigation, 200% zoom, mobile drawer focus restore & strict lab-only isolation", async ({ page }) => {
  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 720, height: 900 });
  await assertNoHorizontalOverflow(page, "200% zoom (720px)");

  // Mobile drawer focus restoration at 375px
  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 375, height: 812 });
  const menuBtn = page.getByRole("button", { name: /Open navigation|Menu/i }).first();
  await menuBtn.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(menuBtn).toBeFocused();

  // Strict lab-only isolation
  await openDay(page, "/lab/app-shell/trades/day", "midnight", { width: 1440, height: 900 });
  await expect(page.locator('[data-trades-day-shell="s2b"]')).toHaveCount(0);
  await expect(page.locator('[data-day-card="s2b"]')).toHaveCount(0);
  await expect(page.locator('[data-trades-calendar="s2b"]')).toHaveCount(0);

  await openDay(page, "/lab/app-shell/trades/table?design=premium", "midnight", { width: 1440, height: 900 });
  await expect(page.locator('[data-trades-day-shell="s2b"]')).toHaveCount(0);
  await expect(page.locator('[data-trades-day-records="s2b"]')).toHaveCount(0);

  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);
  await expect(page.locator('[data-dashboard-shell="v4b"]')).toHaveCount(1);
  await expect(page.locator('[data-trades-day-shell="s2b"]')).toHaveCount(0);

  await page.goto("/lab/app-shell/reports/performance?design=premium");
  await settled(page);
  await expect(page.locator('[data-trades-day-shell="s2b"]')).toHaveCount(0);
});

/* ----------------------- Codex review P2 regression coverage ----------------------- */

test("Codex P2-1: cross-month deep link syncs Calendar month/selection and Back to hashless URL clears stale state", async ({ page }) => {
  // 1. Cross-month deep link: October card receives focus AND Calendar switches to October 2026 with 29 selected
  await openDay(page, "/lab/app-shell/trades/day-states?design=premium#day-2026-10-29", "midnight", { width: 1440, height: 900 });
  const cal = page.locator('[data-trades-calendar="s2b"]');
  const readout = page.locator('[data-trades-calendar-readout="s2b"]');
  await expect(cal.locator("#mini-calendar")).toHaveText("October 2026");
  const oct29 = cal.locator('[data-calendar-day-link="2026-10-29"]');
  await expect(oct29).toHaveAttribute("data-selected", "true");
  await expect(readout).toContainText("29 Oct 2026");
  await expect(readout).toContainText("−0.50R");
  const octCard = page.locator("#day-2026-10-29");
  await expect(octCard).toHaveAttribute("data-expanded", "true");
  await expect(octCard.getByRole("button", { name: "Thu, 29 Oct 2026", exact: true })).toBeFocused();

  // Manual month browsing remains functional after cross-month deep link
  await cal.getByRole("button", { name: "Next month" }).click();
  await expect(cal.locator("#mini-calendar")).toHaveText("November 2026");

  // 2. Select 17 Nov on primary Day preview, then press Back to hashless URL -> stale selection & +3.94R readout clear
  await openDay(page, "/lab/app-shell/trades/day?design=premium", "midnight", { width: 1440, height: 900 });
  const novCal17 = cal.locator('[data-calendar-day-link="2026-11-17"]');
  await novCal17.click();
  await page.mouse.move(10, 10);
  await expect(page).toHaveURL(/#day-2026-11-17$/);
  await expect(novCal17).toHaveAttribute("data-selected", "true");
  await expect(readout).toContainText("17 Nov 2026");
  await expect(readout).toContainText("+3.94R");

  await page.goBack();
  await expect(page).not.toHaveURL(/#day-/);
  await expect(novCal17).not.toHaveAttribute("data-selected", "true");
  await expect(readout).not.toContainText("+3.94R");
  await expect(readout).toHaveClass(/sr-only/);

  // 3. Forward restores 17 Nov selection & +3.94R readout
  await page.goForward();
  await expect(page).toHaveURL(/#day-2026-11-17$/);
  await expect(novCal17).toHaveAttribute("data-selected", "true");
  await expect(readout).toContainText("17 Nov 2026");
  await expect(readout).toContainText("+3.94R");
});

test("Codex P2-2: mixed-currency missing-R day shows unavailable chart state while single-currency fallback preserves monetary chart", async ({ page }) => {
  // 1. Mixed-currency route: 24 Nov has no valid R and no common currency -> no currency-less +850.00 chart or aria-label
  await openDay(page, "/lab/app-shell/trades/day-mixed-currencies?design=premium", "midnight", { width: 1440, height: 900 });
  const mixedDay24 = page.locator("#day-2026-11-24");
  await expect(mixedDay24.locator('[data-day-chart-unavailable="s2b"]')).toBeVisible();
  await expect(mixedDay24.locator('[data-day-chart-unavailable="s2b"]')).toContainText("different currencies");
  await expect(mixedDay24.locator('[data-day-chart="s2b"] [role="img"]')).toHaveCount(0);
  await expect(mixedDay24).not.toContainText("+850.00");

  // 2. Single-currency route: 24 Nov has no valid R but valid USD currency -> legitimate USD monetary chart fallback & Privacy masking
  await openDay(page, "/lab/app-shell/trades/day-states?design=premium", "midnight", { width: 1440, height: 900 });
  const usdDay24 = page.locator("#day-2026-11-24");
  const usdChart = usdDay24.locator('[data-day-chart="s2b"] [role="img"]');
  await expect(usdChart).toBeVisible();
  await expect(usdChart).toHaveAttribute("aria-label", /\+\$850\.00/);
  await expect(usdDay24.locator('[data-day-chart-unavailable="s2b"]')).toHaveCount(0);

  // Privacy mode masks the single-currency monetary fallback chart aria-label
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(usdChart).not.toHaveAttribute("aria-label", /\$850/);
});
