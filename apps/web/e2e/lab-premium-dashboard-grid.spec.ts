import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "./test";
import { settled } from "./settled";

/** Verify every visible interactive Calendar day button is >= 44×44px and non-overlapping. */
async function assertCalendarDayTouchTargets(cal: Locator, label: string) {
  const buttons = cal.locator("[data-calendar-day-btn]:visible");
  const count = await buttons.count();
  expect(count, `${label} should render interactive day buttons`).toBeGreaterThan(0);

  const boxes = await buttons.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.getAttribute("aria-label") ?? "",
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    }),
  );

  for (const b of boxes) {
    expect(b.width, `${label} "${b.label}" width ${b.width.toFixed(1)}px`).toBeGreaterThanOrEqual(44);
    expect(b.height, `${label} "${b.label}" height ${b.height.toFixed(1)}px`).toBeGreaterThanOrEqual(44);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlaps = a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
      expect(overlaps, `${label} day buttons "${a.label}" and "${b.label}" overlap`).toBe(false);
    }
  }
}

/** Verify every visible Calendar cell has no text overflow and no overlapping child values. */
async function assertCalendarCellsClean(cal: Locator, label: string) {
  const cells = cal.locator('[data-calendar-table="v4b"] tbody td');
  const issues = await cells.evaluateAll((tds) => {
    const problems: string[] = [];
    for (const td of tds) {
      const r = td.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (td.scrollWidth > td.clientWidth + 1.5) {
        problems.push(`td horizontal overflow (${td.scrollWidth} > ${td.clientWidth}): ${(td.textContent ?? "").trim()}`);
      }
      if (td.scrollHeight > td.clientHeight + 1.5) {
        problems.push(`td vertical overflow (${td.scrollHeight} > ${td.clientHeight}): ${(td.textContent ?? "").trim()}`);
      }
      const visibleChildren = [...td.querySelectorAll("span, p")].filter((el) => {
        if (el.classList.contains("sr-only")) return false;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
        const cr = el.getBoundingClientRect();
        return cr.width > 0 && cr.height > 0 && el.children.length === 0 && (el.textContent ?? "").trim().length > 0;
      });
      for (const el of visibleChildren) {
        const cr = el.getBoundingClientRect();
        if (cr.right > r.right + 1.5 || cr.left < r.left - 1.5 || cr.bottom > r.bottom + 1.5) {
          problems.push(`value "${(el.textContent ?? "").trim()}" escapes cell bounds`);
        }
      }
    }
    return problems;
  });
  expect(issues, `${label} cell layout issues`).toEqual([]);
}

/** Walk Tab forward from Cumulative InfoTip through Drawdown InfoTip, then Shift+Tab back, verifying focus visibility and no traps. */
async function assertSequentialTabOrder(page: Page, label: string) {
  const startBtn = page.locator('[data-grid-layout="v4b"] section[aria-labelledby="cumulative"] header button').first();
  const endBtn = page.locator('[data-grid-layout="v4b"] section[aria-labelledby="drawdown"] header button').first();
  await startBtn.focus();
  await expect(startBtn).toBeFocused();

  const visitedCards: string[] = [];
  let visibleFocusCount = 0;
  let steps = 0;
  const maxSteps = 80;

  while (steps < maxSteps) {
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return null;
      const section = el.closest('[data-grid-layout="v4b"] > section[aria-labelledby]');
      const cs = getComputedStyle(el);
      const hasVisibleFocus =
        (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
        (cs.boxShadow !== "none" && cs.boxShadow.length > 0);
      return {
        cardId: section?.getAttribute("aria-labelledby") ?? null,
        hasVisibleFocus,
        matchesFocusVisible: el.matches(":focus-visible"),
      };
    });
    if (info?.cardId && visitedCards[visitedCards.length - 1] !== info.cardId) {
      visitedCards.push(info.cardId);
    }
    if (info?.hasVisibleFocus) visibleFocusCount++;
    if (await endBtn.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
    steps++;
  }

  expect(steps, `${label}: Tab should reach Drawdown without focus traps`).toBeLessThan(maxSteps);
  expect(visitedCards, `${label}: coherent sequential card order`).toEqual([
    "cumulative",
    "scores",
    "daily",
    "progress",
    "recent",
    "calendar",
    "drawdown",
  ]);
  expect(visibleFocusCount, `${label}: focused controls must show visible focus indicators`).toBeGreaterThan(0);

  // Reverse with Shift+Tab and verify we return to the starting Cumulative control cleanly.
  let backSteps = 0;
  while (backSteps < steps + 4) {
    await page.keyboard.press("Shift+Tab");
    backSteps++;
    if (await startBtn.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(startBtn, `${label}: Shift+Tab should return cleanly to Cumulative`).toBeFocused();
}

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
async function cardBox(page: Page, headingId: string, rootSelector = '[data-grid-layout="v4b"]') {
  return page.locator(`${rootSelector} section[aria-labelledby="${headingId}"]`).first().evaluate((el) => {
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

/** Resize the viewport so the usable Dashboard content area (after shell + ultrawide gutters) hits an exact target width in px. */
async function resizeToMainContentWidth(page: Page, targetContentWidth: number, height = 900) {
  await page.setViewportSize({ width: targetContentWidth + 320, height });
  await page.waitForTimeout(80);
  for (let i = 0; i < 6; i++) {
    const actual = await page.locator("main").first().evaluate((mainEl) => {
      const mcs = getComputedStyle(mainEl);
      const gutterEl = mainEl.querySelector('[data-dashboard-gutter="v4b"]');
      const gcs = gutterEl ? getComputedStyle(gutterEl) : null;
      return Math.round(
        mainEl.getBoundingClientRect().width -
          parseFloat(mcs.paddingLeft) -
          parseFloat(mcs.paddingRight) -
          (gcs ? parseFloat(gcs.paddingLeft) + parseFloat(gcs.paddingRight) : 0),
      );
    });
    const diff = targetContentWidth - actual;
    if (diff === 0) return actual;
    const current = page.viewportSize()!.width;
    await page.setViewportSize({ width: Math.max(320, current + diff), height });
    await page.waitForTimeout(70);
  }
  return page.locator("main").first().evaluate((mainEl) => {
    const mcs = getComputedStyle(mainEl);
    const gutterEl = mainEl.querySelector('[data-dashboard-gutter="v4b"]');
    const gcs = gutterEl ? getComputedStyle(gutterEl) : null;
    return Math.round(
      mainEl.getBoundingClientRect().width -
        parseFloat(mcs.paddingLeft) -
        parseFloat(mcs.paddingRight) -
        (gcs ? parseFloat(gcs.paddingLeft) + parseFloat(gcs.paddingRight) : 0),
    );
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

    // Verify all 7 analytical cards present + Progress retained + Challenge card below.
    for (const id of ["cumulative", "scores", "daily", "progress", "recent", "calendar", "drawdown"] as const) {
      await expect(page.locator(`section[aria-labelledby="${id}"]`)).toBeVisible();
    }
    await expect(page.locator('section[aria-labelledby="band-account"]')).toBeVisible();

    // Verify Row 1–3 placement at 1440px (standard 3-track desktop).
    const cum = await cardBox(page, "cumulative");
    const scores = await cardBox(page, "scores");
    const daily = await cardBox(page, "daily");
    const progress = await cardBox(page, "progress");
    const recent = await cardBox(page, "recent");
    const calendar = await cardBox(page, "calendar");
    const drawdown = await cardBox(page, "drawdown");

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
    // Account balance is the cumulative card's second curve, not a card of its own.
    await expect(page.locator('section[aria-labelledby="balance"]')).toHaveCount(0);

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

test("exact responsive boundaries (759/760, 1079/1080, 1599/1600, 1999–2001 fluid, 2559/2560 gutters, 2879–2881 cap) & sidebar collapse without reload", async ({ page }) => {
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
  // Narrow stack order: Cumulative -> Scores -> Daily -> Progress -> Recent -> Calendar -> Drawdown.
  const order759 = await Promise.all(
    ["cumulative", "scores", "daily", "progress", "recent", "calendar", "drawdown"].map((id) => cardBox(page, id)),
  );
  for (let i = 1; i < order759.length; i++) {
    expect(order759[i]!.top).toBeGreaterThan(order759[i - 1]!.top);
  }

  await resizeToMainContentWidth(page, 760);
  m = await gridMetrics(page);
  expect(m.colCount).toBe(2);
  expect(m.columnGap).toBe(20);
  // Tablet placement: R1 Cum (full), R2 Scores | Progress, R3 Daily | Recent, R4 Cal (full), R5 DD (full).
  const tCum = await cardBox(page, "cumulative");
  const tScores = await cardBox(page, "scores");
  const tProg = await cardBox(page, "progress");
  const tDaily = await cardBox(page, "daily");
  const tRecent = await cardBox(page, "recent");
  const tCal = await cardBox(page, "calendar");
  const tDd = await cardBox(page, "drawdown");
  expect(tCum.width).toBe(m.width);
  expect(tScores.top).toBe(tProg.top);
  expect(tDaily.top).toBe(tRecent.top);
  expect(tCal.width).toBe(m.width);
  expect(tDd.width).toBe(m.width);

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
  // Wide desktop placement: R1 Cum (2) | Scores (1) | Calendar (1), R2 Daily | Progress | Recent | Drawdown.
  const wCum = await cardBox(page, "cumulative");
  const wScores = await cardBox(page, "scores");
  const wCal = await cardBox(page, "calendar");
  const wDaily = await cardBox(page, "daily");
  const wProg = await cardBox(page, "progress");
  const wRecent = await cardBox(page, "recent");
  const wDd = await cardBox(page, "drawdown");
  expect(wCum.top).toBe(wScores.top);
  expect(wScores.top).toBe(wCal.top);
  expect(wDaily.top).toBe(wProg.top);
  expect(wProg.top).toBe(wRecent.top);
  expect(wRecent.top).toBe(wDd.top);

  // Calendar at 1600px usable width (~385px card, ~343px container): restored pre-V4B compact design, zero overflow, exact fixture values.
  const calCard = page.locator('[data-grid-layout="v4b"] section[aria-labelledby="calendar"]');
  expect(await calCard.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(calCard.locator('[data-calendar-table="v4b"][data-calendar-compact="true"]')).toBeVisible();

  // Verify specific visible fixture signed results (1-decimal compact daily R), full-precision weekly totals, and accessible trade counts & journaled state.
  const day2 = calCard.locator('[data-calendar-table="v4b"] [data-calendar-day="2"]');
  await expect(day2).toContainText("+0.9R");
  await expect(day2).toContainText("1 trade");
  await expect(day2).toHaveAttribute("title", /1 trade/);
  await expect(calCard.locator('[data-calendar-table="v4b"] [data-calendar-day="3"]')).toContainText("−1.1R");
  await expect(calCard.locator('[data-calendar-table="v4b"] [data-calendar-day="12"]')).toContainText("+4.2R");
  await expect(calCard.locator('[data-calendar-table="v4b"] [data-calendar-day="19"]')).toContainText("+2.0R");
  await expect(calCard.locator('[data-calendar-table="v4b"] [title*="Journaled"]').first()).toBeVisible();
  await expect(calCard.locator('[data-calendar-table="v4b"]')).toContainText("Journaled");
  const week2 = calCard.locator('[data-calendar-table="v4b"] [data-calendar-week="2"]');
  await expect(week2).toContainText("+3.76R");
  await expect(week2).toContainText("4 trades");
  await expect(calCard.locator('[data-calendar-table="v4b"] [data-calendar-week="3"]')).toContainText("+3.03R");
  await expect(calCard.locator('[data-calendar-table="v4b"] [data-calendar-week="4"]')).toContainText("+3.78R");
  await assertCalendarCellsClean(calCard, "1600px primary Calendar");

  // Compact row height preserved (~48px h-12, not expanded 66px rows).
  const day2Height1600 = await day2.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  expect(day2Height1600, `1600px compact day cell height ${day2Height1600}px`).toBeLessThanOrEqual(52);

  // Measure intrinsic Calendar content height (independent of CSS Grid row stretch) and verify Row 1 stays balanced.
  const intrinsicCalHeight = await calCard.evaluate((card) => {
    const header = card.querySelector("header")!.getBoundingClientRect();
    const wrap = card.querySelector('[data-calendar-responsive="v4b"]')!;
    const children = [...wrap.children].filter((c) => getComputedStyle(c).display !== "none");
    const first = children[0]!.getBoundingClientRect();
    const last = children[children.length - 1]!.getBoundingClientRect();
    const cs = getComputedStyle(card);
    return Math.round(header.height + (last.bottom - first.top) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 16);
  });
  expect(intrinsicCalHeight, `intrinsic Calendar height ${intrinsicCalHeight}px`).toBeLessThanOrEqual(460);
  expect(intrinsicCalHeight, `Calendar (${intrinsicCalHeight}px) must not inflate Row 1 (${wCum.height}px)`).toBeLessThanOrEqual(wCum.height);
  expect(wCum.height, `Row 1 height ${wCum.height}px should not be excessively tall`).toBeLessThanOrEqual(560);

  // Exact 1999 / 2000 / 2001px usable-width checks: content expands fluidly beyond 2000px (old cap removed).
  await resizeToMainContentWidth(page, 1999);
  expect((await gridMetrics(page)).width).toBe(1999);

  await resizeToMainContentWidth(page, 2000);
  expect((await gridMetrics(page)).width).toBe(2000);

  await resizeToMainContentWidth(page, 2001);
  expect((await gridMetrics(page)).width).toBe(2001);

  // Exact 2559px vs 2560px viewport outer gutter transition: 24px standard -> 32px ultrawide (no double padding).
  await page.setViewportSize({ width: 2559, height: 1440 });
  await page.waitForTimeout(80);
  const gutter2559 = await page.evaluate(() => {
    const main = document.querySelector("main")!.getBoundingClientRect();
    const shell = document.querySelector('[data-dashboard-shell="v4b"]')!.getBoundingClientRect();
    return {
      left: Math.round(shell.left - main.left),
      right: Math.round(main.right - shell.right),
      width: Math.round(shell.width),
    };
  });
  expect(gutter2559.left).toBe(24);
  expect(gutter2559.right).toBe(24);

  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.waitForTimeout(80);
  const gutter2560 = await page.evaluate(() => {
    const main = document.querySelector("main")!.getBoundingClientRect();
    const shell = document.querySelector('[data-dashboard-shell="v4b"]')!.getBoundingClientRect();
    return {
      left: Math.round(shell.left - main.left),
      right: Math.round(main.right - shell.right),
      width: Math.round(shell.width),
    };
  });
  expect(gutter2560.left).toBe(32);
  expect(gutter2560.right).toBe(32);
  expect(gutter2560.width).toBe(2248);

  // Exact 2879 / 2880 / 2881px usable content width cap check.
  await resizeToMainContentWidth(page, 2879, 1440);
  expect((await gridMetrics(page)).width).toBe(2879);

  await resizeToMainContentWidth(page, 2880, 1440);
  expect((await gridMetrics(page)).width).toBe(2880);

  await resizeToMainContentWidth(page, 2881, 1440);
  expect((await gridMetrics(page)).width).toBe(2880);

  // At 3600px ultrawide viewport: capped at 2880px, horizontally centred inside <main>, and all Dashboard bands share aligned outer edges.
  await page.setViewportSize({ width: 3600, height: 1500 });
  await page.waitForTimeout(100);
  const ultrawide = await page.evaluate(() => {
    const main = document.querySelector("main")!.getBoundingClientRect();
    const shell = document.querySelector('[data-dashboard-shell="v4b"]')!.getBoundingClientRect();
    const today = document.querySelector('[data-today-strip="v4a"]')!.getBoundingClientRect();
    const kpi = document.querySelector('[data-kpi-grid="v4a"]')!.getBoundingClientRect();
    const grid = document.querySelector('[data-grid-layout="v4b"]')!.getBoundingClientRect();
    const headerRow = document.querySelector('[data-dashboard-shell="v4b"] > :first-child > :first-child')!.getBoundingClientRect();
    return {
      shellWidth: Math.round(shell.width),
      leftMargin: Math.round(shell.left - main.left),
      rightMargin: Math.round(main.right - shell.right),
      alignedLeft:
        Math.abs(headerRow.left - shell.left) <= 1 &&
        Math.abs(today.left - shell.left) <= 1 &&
        Math.abs(kpi.left - shell.left) <= 1 &&
        Math.abs(grid.left - shell.left) <= 1,
      alignedRight:
        Math.abs(headerRow.right - shell.right) <= 1 &&
        Math.abs(today.right - shell.right) <= 1 &&
        Math.abs(kpi.right - shell.right) <= 1 &&
        Math.abs(grid.right - shell.right) <= 1,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  expect(ultrawide.shellWidth).toBe(2880);
  expect(Math.abs(ultrawide.leftMargin - ultrawide.rightMargin)).toBeLessThanOrEqual(1);
  expect(ultrawide.alignedLeft).toBe(true);
  expect(ultrawide.alignedRight).toBe(true);
  expect(ultrawide.overflow).toBe(false);
  expect((await gridMetrics(page)).colCount).toBe(4);

  // Above 480px Calendar container width (3600px ultrawide ~663px container): restored pre-V4B compact design must NOT expand to 66px rows or visible "Week N" / "1 trade" labels.
  const ultrawideCalCheck = await calCard.evaluate((card) => {
    const wrap = card.querySelector('[data-calendar-responsive="v4b"]')!;
    const dayCell = card.querySelector('[data-calendar-table="v4b"] [data-calendar-day="2"]')!;
    const visibleText = [...card.querySelectorAll('[data-calendar-table="v4b"] tbody span')].filter((s) => {
      if (s.classList.contains("sr-only")) return false;
      const cs = getComputedStyle(s);
      return cs.display !== "none" && cs.visibility !== "hidden" && s.getBoundingClientRect().width > 0;
    }).map((s) => (s.textContent ?? "").trim());
    return {
      containerWidth: Math.round(wrap.getBoundingClientRect().width),
      dayHeight: Math.round(dayCell.getBoundingClientRect().height),
      hasVisibleWeekLabel: visibleText.some((t) => /^Week\s+\d+$/.test(t)),
      hasVisibleTradeCount: visibleText.some((t) => /\btrades?\b/i.test(t)),
    };
  });
  expect(ultrawideCalCheck.containerWidth).toBeGreaterThan(480);
  expect(ultrawideCalCheck.dayHeight, `ultrawide Calendar day height ${ultrawideCalCheck.dayHeight}px must stay compact`).toBeLessThanOrEqual(52);
  expect(ultrawideCalCheck.hasVisibleWeekLabel).toBe(false);
  expect(ultrawideCalCheck.hasVisibleTradeCount).toBe(false);
  await assertCalendarCellsClean(calCard, "3600px ultrawide compact Calendar");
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

  // Privacy mode masks dollar values in Account balance, the cumulative card's second curve.
  const balCard = page.locator('section[aria-labelledby="cumulative"]');
  await balCard.getByRole("radio", { name: "Balance" }).click();
  await expect(balCard.getByRole("heading", { name: "Account balance" })).toBeVisible();
  await page.getByRole("button", { name: /Hide amounts|Privacy/i }).click();
  await expect(balCard.locator('[role="img"]')).toHaveAttribute("aria-label", /•••/);

  // Recent trade link navigates to trade detail page.
  const firstTradeLink = page.locator('section[aria-labelledby="recent"] tbody a[href]').first();
  await expect(firstTradeLink).toBeVisible();
  const href = await firstTradeLink.getAttribute("href");
  expect(href).toMatch(/^\/lab\/app-shell\/trade\//);

  // Real sequential Tab & Shift+Tab navigation across all interactive Dashboard cards at 3-column (1440px), tablet (820px), and 4-column (1600px usable width).
  await assertSequentialTabOrder(page, "1440px 3-column");

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(100);
  await assertSequentialTabOrder(page, "820px tablet 2-column");

  await resizeToMainContentWidth(page, 1600);
  await assertSequentialTabOrder(page, "1600px 4-column (Calendar in Row 1)");

  // Explicit desktop (1920×1080) keyboard day inspection: Tab to a traded day, verify visible focus + full-precision aria-label, activate with Enter & toggle off with Space.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const desktopDayBtns = cal.locator('[data-calendar-table="v4b"] [data-calendar-day-btn]:visible');
  expect(await desktopDayBtns.count(), "1920px desktop Calendar must expose interactive traded day buttons").toBeGreaterThanOrEqual(12);

  // At rest, readout has no permanent desktop clutter (sr-only).
  const readout = cal.locator('[data-calendar-readout="v4b"]');
  expect(await readout.evaluate((el) => el.classList.contains("sm:pointer-fine:sr-only"))).toBe(true);

  // Tab from the last Calendar navigation link into the first traded day button.
  const lastNavLink = cal.locator("a[href]").last();
  await lastNavLink.focus();
  await page.keyboard.press("Tab");
  const firstDayBtn = desktopDayBtns.first();
  await expect(firstDayBtn).toBeFocused();
  const focusCheck = await firstDayBtn.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      ariaLabel: el.getAttribute("aria-label") ?? "",
      ariaPressed: el.getAttribute("aria-pressed"),
      hasVisibleFocus:
        (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) ||
        (cs.boxShadow !== "none" && cs.boxShadow.length > 0),
    };
  });
  expect(focusCheck.hasVisibleFocus, "desktop Calendar day button must show visible keyboard focus").toBe(true);
  expect(focusCheck.ariaLabel).toMatch(/\+0\.93R/);
  expect(focusCheck.ariaLabel).toMatch(/1 trade/);
  expect(focusCheck.ariaLabel).toMatch(/Journaled/);
  expect(focusCheck.ariaPressed).toBe("false");

  // Activate with Enter: selects day and shows full-precision live announcement.
  await page.keyboard.press("Enter");
  await expect(firstDayBtn).toHaveAttribute("aria-pressed", "true");
  await expect(readout).toBeVisible();
  await expect(readout).toContainText("+0.93R");
  await expect(readout).toContainText("1 trade");
  expect(await readout.evaluate((el) => el.classList.contains("sm:pointer-fine:sr-only"))).toBe(false);

  // Toggle off with Space: deselects day and removes visual clutter at rest.
  await page.keyboard.press("Space");
  await expect(firstDayBtn).toHaveAttribute("aria-pressed", "false");
  expect(await readout.evaluate((el) => el.classList.contains("sm:pointer-fine:sr-only"))).toBe(true);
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
  // Verify compact Calendar with longer 160R values (+87.0R, +44.8R, −8.5R, No R, full weekly totals & accessible trade counts) has zero cell overflow/overlap at 1600px usable width.
  await resizeToMainContentWidth(page, 1600);
  const wideCal = page.locator('[data-grid-state-case="wide-160r"] [data-grid-layout="v4b"] section[aria-labelledby="calendar"]');
  const wideDay16 = wideCal.locator('[data-calendar-table="v4b"] [data-calendar-day="16"]');
  await expect(wideDay16).toContainText("+87.0R");
  await expect(wideDay16).toContainText("2 trades");
  await expect(wideDay16).toHaveAttribute("title", /2 trades/);
  const wideDay11 = wideCal.locator('[data-calendar-table="v4b"] [data-calendar-day="11"]');
  await expect(wideDay11).toContainText("+44.8R");
  await expect(wideDay11).toContainText("3 trades");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-day="13"]')).toContainText("−8.5R");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-day="9"]')).toContainText("No R");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-week="2"]')).toContainText("+36.70R");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-week="2"]')).toContainText("6 trades");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-week="3"]')).toContainText("+36.30R");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-week="3"]')).toContainText("5 trades");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-week="4"]')).toContainText("+87.00R");
  await expect(wideCal.locator('[data-calendar-table="v4b"] [data-calendar-week="4"]')).toContainText("2 trades");
  await assertCalendarCellsClean(wideCal, "1600px wide-160r Calendar");

  // Also check longer currency ($) values on the restored compact Calendar at 1600px usable width.
  const viewMode = page.getByRole("radiogroup", { name: "View mode" });
  await viewMode.getByRole("radio", { name: "Account currency" }).click();
  await page.waitForTimeout(100);
  await expect(wideCal.locator('[data-calendar-table="v4b"]')).toContainText("$");
  await assertCalendarCellsClean(wideCal, "1600px wide-160r Calendar ($ currency)");
  await viewMode.getByRole("radio").first().click();
  await page.waitForTimeout(80);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(120);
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
  await expect(page.locator('[data-grid-state-case="negative"] [data-grid-layout="v4b"] section[aria-labelledby="drawdown"]')).toContainText("In drawdown");

  // 4. Optional Progress absent: redistributes space cleanly with ZERO empty cells at 1080px, 1600px, and 760px.
  await page.goto("/lab/app-shell/with-trades/grid-states?design=premium&case=no-progress");
  await settled(page);
  const noProgRoot = '[data-grid-state-case="no-progress"] [data-grid-layout="v4b"]';
  await expect(page.locator('[data-grid-state-case="no-progress"] section[aria-labelledby="progress"]')).toHaveCount(0);
  // At 1440px (3-track): Daily spans 2 tracks beside Recent (1 track) -> combined width + gap = grid width!
  // Retried: the sidebar opens to its width in about 0.2 s and the grid narrows with it.
  await expect(async () => {
    const m1440 = await gridMetrics(page, noProgRoot);
    const d1440 = await cardBox(page, "daily", noProgRoot);
    const r1440 = await cardBox(page, "recent", noProgRoot);
    expect(d1440.top).toBe(r1440.top);
    expect(Math.abs(d1440.width + r1440.width + m1440.columnGap - m1440.width)).toBeLessThanOrEqual(2);
  }).toPass({ timeout: 5000 });

  // At 1600px (4-track): Daily spans 2 tracks + Recent (1) + Drawdown (1) = full row!
  await resizeToMainContentWidth(page, 1600);
  const m1600 = await gridMetrics(page, noProgRoot);
  const d1600 = await cardBox(page, "daily", noProgRoot);
  const r1600 = await cardBox(page, "recent", noProgRoot);
  const dd1600 = await cardBox(page, "drawdown", noProgRoot);
  expect(d1600.top).toBe(r1600.top);
  expect(r1600.top).toBe(dd1600.top);
  expect(Math.abs(d1600.width + r1600.width + dd1600.width + m1600.columnGap * 2 - m1600.width)).toBeLessThanOrEqual(3);

  // At 760px (2-track tablet): Scores spans full width (2 tracks) in Row 2!
  await resizeToMainContentWidth(page, 760);
  const m760 = await gridMetrics(page, noProgRoot);
  const s760 = await cardBox(page, "scores", noProgRoot);
  expect(s760.width).toBe(m760.width);

  // 5. Mixed currency: balance unavailable note shown, no overflow.
  await page.goto("/lab/app-shell/with-trades/grid-states?design=premium&case=mixed-currency");
  await settled(page);
  const mixedCum = page.locator('[data-grid-state-case="mixed-currency"] [data-grid-layout="v4b"] section[aria-labelledby="cumulative"]');
  await mixedCum.getByRole("radio", { name: "Balance" }).click();
  await expect(mixedCum).toContainText("USD and GBP");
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

  // Interactive Calendar day touch targets (>= 44×44px, non-overlapping) and weekly totals across phone widths (375, 390, 400, 414, 430px) + exact 379/380px container transition + axe.
  const cal = page.locator('[data-grid-layout="v4b"] section[aria-labelledby="calendar"]');
  for (const width of [375, 390, 400, 414, 430] as const) {
    await page.setViewportSize({ width, height: 812 });
    await page.waitForTimeout(80);
    await expect(cal.locator('[data-calendar-narrow="v4b"]')).toBeVisible();
    await expect(cal.locator('[data-calendar-table="v4b"]')).toBeHidden();
    await assertCalendarDayTouchTargets(cal, `${width}px phone Calendar`);
    await expect(cal.locator('[data-calendar-narrow="v4b"]')).toContainText("Week 2");
    await expect(cal.locator('[data-calendar-narrow="v4b"]')).toContainText("+3.76R");
    await expect(cal.locator('[data-calendar-narrow="v4b"]')).toContainText("4 trades");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    if (width === 375 || width === 400) {
      const mobileAxe = await new AxeBuilder({ page }).include('[data-grid-layout="v4b"]').analyze();
      expect(mobileAxe.violations, `${width}px mobile axe violations`).toEqual([]);
    }
  }

  // Exact Calendar container transition boundary on coarse pointer: 379px (narrow 7-col) vs 380px (8-col table, both >= 44×44px).
  const resizeCalendarContainer = async (targetWidth: number) => {
    await page.setViewportSize({ width: targetWidth + 54, height: 812 });
    await page.waitForTimeout(60);
    for (let i = 0; i < 4; i++) {
      const actual = await cal.locator('[data-calendar-responsive="v4b"]').evaluate((el) => Math.round(el.getBoundingClientRect().width));
      const diff = targetWidth - actual;
      if (diff === 0) return actual;
      await page.setViewportSize({ width: page.viewportSize()!.width + diff, height: 812 });
      await page.waitForTimeout(60);
    }
    return cal.locator('[data-calendar-responsive="v4b"]').evaluate((el) => Math.round(el.getBoundingClientRect().width));
  };

  expect(await resizeCalendarContainer(379)).toBe(379);
  await expect(cal.locator('[data-calendar-narrow="v4b"]')).toBeVisible();
  await assertCalendarDayTouchTargets(cal, "379px Calendar container (narrow)");

  expect(await resizeCalendarContainer(380)).toBe(380);
  await expect(cal.locator('[data-calendar-table="v4b"]')).toBeVisible();
  await assertCalendarDayTouchTargets(cal, "380px Calendar container (table)");

  // Exact Calendar container widths 399px through 405px inclusive (verifies border-spacing-1 transition at 404px never drops below 44×44px).
  for (const containerWidth of [399, 400, 401, 402, 403, 404, 405] as const) {
    expect(await resizeCalendarContainer(containerWidth)).toBe(containerWidth);
    await expect(cal.locator('[data-calendar-table="v4b"]')).toBeVisible();
    await assertCalendarDayTouchTargets(cal, `${containerWidth}px Calendar container (table)`);
  }

  // Interactive day tap works on 375px phone.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(80);
  await cal.locator('[data-calendar-day-btn]:visible').first().click();
  await expect(cal.locator('[aria-live="polite"]').last()).toContainText("trade");

  // 820px coarse-pointer tablet: verify 2-track layout and >= 44×44px non-overlapping interactive Calendar day targets.
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(100);
  expect((await gridMetrics(page)).colCount).toBe(2);
  await expect(cal.locator('[data-calendar-table="v4b"]')).toBeVisible();
  await assertCalendarDayTouchTargets(cal, "820px coarse tablet Calendar");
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
  await page.goto("/lab/reports/performance?design=premium");
  await settled(page);
  await expect(page.locator('[data-chart-style="v4b"]')).toHaveCount(0);
  const reportsStroke = await page.locator("path.recharts-area-curve").first().getAttribute("stroke-width");
  expect(reportsStroke).toBe("2.5");
});
