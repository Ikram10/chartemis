import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { endpoint, gradingServer, sessionCookie } from "./grading-server";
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

/** Resize the viewport so the `<main>` KPI container hits an exact target content width in px. */
async function resizeToContentWidth(page: Page, targetContentWidth: number, height = 900) {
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

/** Verify every actionable link inside a Today strip is >= 44px tall and no two links overlap. */
async function assertTodayTouchTargets(strip: Locator, label: string) {
  const rects = await strip.locator("a[href]").evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.textContent ?? "").trim(),
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    }),
  );
  expect(rects.length, `${label} should contain actionable links`).toBeGreaterThan(0);
  for (const r of rects) {
    expect(r.height, `${label} link "${r.text}" height ${r.height}px`).toBeGreaterThanOrEqual(44);
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i]!;
      const b = rects[j]!;
      const overlaps = a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
      expect(overlaps, `${label} links "${a.text}" and "${b.text}" overlap`).toBe(false);
    }
  }
}

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme}: V4A primary route desktop 1440, 144px KPIs, beside ProfitBeam, Today strip, Option B & axe`, async ({ page }) => {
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

    // Five equal KPI cards in one row hitting the 144px desktop height target (144–148px).
    const kpiGrid = page.locator('[data-kpi-grid="v4a"]');
    await expect(kpiGrid).toHaveCount(1);
    expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(5);

    const cards = kpiGrid.locator('[data-kpi-card="v4a"]');
    await expect(cards).toHaveCount(5);
    const heights = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    for (const h of heights) {
      expect(h, `KPI card height ${h}px`).toBeGreaterThanOrEqual(144);
      expect(h, `KPI card height ${h}px`).toBeLessThanOrEqual(148);
    }

    // Profit Factor retains the approved ProfitBeam SVG beside the ratio at 1440px.
    const pfCard = kpiGrid.locator('section[aria-label="Profit factor"]');
    await expect(pfCard.locator('svg[role="img"]')).toHaveCount(1);
    const pfColsAt1440 = await pfCard.locator('[data-kpi-layout="beside"]').evaluate((el) =>
      getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,
    );
    expect(pfColsAt1440).toBe(2);

    // Zero horizontal overflow and zero text clipping/ellipsis in KPI cards.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const kpiOverflow = await cards.evaluateAll((els) =>
      els.some((el) => el.scrollWidth > el.clientWidth + 1 || [...el.querySelectorAll("p, h3")].some((t) => getComputedStyle(t).textOverflow === "ellipsis")),
    );
    expect(kpiOverflow).toBe(false);

    // Lower DashboardGrid remains untouched (deferred to V4B).
    await expect(page.locator("[data-dashboard-grid]")).toHaveCount(1);

    // Accessibility check on Today strip + KPI region.
    const axe = await new AxeBuilder({ page }).include('[data-today-strip="v4a"]').include('[data-kpi-grid="v4a"]').analyze();
    expect(axe.violations).toEqual([]);
  });
}

test("exact content-width boundaries (559/560, 980–984, 1079/1080) and live sidebar transition without reload", async ({ page }) => {
  await setTheme(page, "midnight");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  // At 1280px with expanded 248px sidebar, content width is ~984px (< 1080px):
  // KPI grid is 2-col with Net R spanning 2, and Today strip stays in its deliberate 2-column grid (no unintended CTA wrap).
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(2);
  const netSpanExpanded = await page.locator('[data-kpi-grid="v4a"] > :first-child').evaluate((el) => getComputedStyle(el).gridColumnEnd);
  expect(netSpanExpanded).toBe("span 2");
  await expect(page.locator("[data-today-primary-row]")).toHaveCSS("display", "grid");
  const ctaAlignedWithToday = await page.locator("[data-today-primary-row]").evaluate((row) => {
    const today = row.querySelector('[data-today-action="today"]')!.getBoundingClientRect();
    const cta = row.querySelector('[data-today-action="primary-cta"]')!.getBoundingClientRect();
    return Math.abs(today.top + today.height / 2 - (cta.top + cta.height / 2)) < 6;
  });
  expect(ctaAlignedWithToday).toBe(true);

  // Collapse sidebar to 68px rail WITHOUT reload -> content width jumps to ~1164px (>= 1080px) -> 5-column KPIs + single-row Today strip.
  await page.getByRole("button", { name: /Collapse the sidebar/i }).click();
  await page.waitForTimeout(150);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(5);
  await expect(page.locator("[data-today-primary-row]")).toHaveCSS("display", "flex");

  // Exact 1079 vs 1080 content-width boundary.
  const w1079 = await resizeToContentWidth(page, 1079);
  expect(w1079).toBe(1079);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(2);
  await expect(page.locator("[data-today-primary-row]")).toHaveCSS("display", "grid");

  const w1080 = await resizeToContentWidth(page, 1080);
  expect(w1080).toBe(1080);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(5);
  await expect(page.locator("[data-today-primary-row]")).toHaveCSS("display", "flex");
  // At 1080px, Today and Grade CTA sit on the same single line (no CTA wrap).
  const singleLineAt1080 = await page.locator("[data-today-primary-row]").evaluate((row) => {
    const today = row.querySelector('[data-today-action="today"]')!.getBoundingClientRect();
    const cta = row.querySelector('[data-today-action="primary-cta"]')!.getBoundingClientRect();
    return Math.abs(today.top + today.height / 2 - (cta.top + cta.height / 2)) < 6;
  });
  expect(singleLineAt1080).toBe(true);
  // At 1080px content width (card content-box ~165px < 172px), ProfitBeam stacks cleanly without clipping.
  const pfColsAt1080 = await page.locator('section[aria-label="Profit factor"] [data-kpi-layout="beside"]').evaluate((el) =>
    getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,
  );
  expect(pfColsAt1080).toBe(1);

  // At 980px usable width: deliberate 2-column grid (no unintended extra CTA row).
  const w980 = await resizeToContentWidth(page, 980);
  expect(w980).toBe(980);
  await expect(page.locator("[data-today-primary-row]")).toHaveCSS("display", "grid");
  expect(await gridColCount(page, "[data-today-primary-row]")).toBe(2);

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

  await page.goto("/lab/app-shell/with-trades");
  await settled(page);
  await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(0);
  await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(0);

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

  await page.goto("/sign-in");
  await settled(page);
  await page.evaluate(() => {
    document.documentElement.dataset.design = "premium";
  });
  await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(0);
  await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(0);
});

test("privacy mode, real small-sample greying colour, real Tab order, and expanded Today reachability (Rule to watch & All limits)", async ({ page }) => {
  await setTheme(page, "marble");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);

  // Record unfiltered Net R colour (laurel).
  const netColorFull = await page.locator('[data-kpi-grid="v4a"] section[aria-label="Net R"] .type-kpi-hero').evaluate((el) => getComputedStyle(el).color);

  // Enable Privacy mode -> cash hidden in Net R card and masked in Today strip.
  await page.getByRole("button", { name: /Hide amounts|Privacy/i }).click();
  await expect(page.locator('[data-kpi-grid="v4a"] section[aria-label="Net R"]')).not.toContainText("$");
  await expect(page.locator('[data-today-strip="v4a"]')).toContainText("•••");
  await expect(page.locator('[data-today-strip="v4a"]')).not.toContainText("$4,122");

  // Real sequential keyboard Tab order through Today strip into KPI InfoTips.
  const todayLink = page.locator('[data-today-strip="v4a"] [data-today-action="today"]');
  await todayLink.focus();
  await expect(todayLink).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-today-strip="v4a"] [data-today-action="next-event"]')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-today-strip="v4a"] [data-today-action="primary-cta"]')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-today-strip="v4a"] [data-today-action="last-import"]')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-kpi-grid="v4a"] section[aria-label="Net R"] button')).toBeFocused();

  // Confirm Rule to watch and All limits remain accessible through expanded Today via the Today link.
  await todayLink.click();
  await page.waitForURL("**/lab/app-shell/day");
  await settled(page);
  await expect(page.getByText("Rule to watch", { exact: true })).toBeVisible();
  await expect(page.getByText("All limits", { exact: true })).toBeVisible();

  // Sample-size greying when filtered to < 10 trades (USD/CAD): Net R numeral switches to muted grey.
  await page.goto("/lab/app-shell/with-trades?design=premium&symbol=USD%2FCAD");
  await settled(page);
  await expect(page.getByRole("status")).toContainText("under 10 trades");
  const netColorSmall = await page.locator('[data-kpi-grid="v4a"] section[aria-label="Net R"] .type-kpi-hero').evaluate((el) => getComputedStyle(el).color);
  const mutedColor = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.className = "text-muted-foreground";
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  expect(netColorSmall).not.toBe(netColorFull);
  expect(netColorSmall).toBe(mutedColor);
});

test("edge states, mixed-currency displayed units, warnings, open-pnl & loading", async ({ page }) => {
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

  // Switch to $ (currency) mode: USD KPI rows display $, while mixed-currency KPI row stays in R with no $ or %.
  await page.getByRole("radio", { name: /Account currency/i }).click();
  await expect(page.locator('[data-state-case="outlier"] section[aria-label="Net P&L"]')).toContainText("+$124,850.50");
  const mixedNet = page.locator('[data-state-case="mixed-currency"] section[aria-label="Net R"]');
  await expect(mixedNet).toContainText("+10.57R");
  await expect(mixedNet).not.toContainText("$");
  await expect(mixedNet).not.toContainText("%");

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

test("375px phone, 820px coarse tablet non-overlapping 44px Today touch targets, and 200% zoom (720px)", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  await context.addInitScript(() => localStorage.setItem("theme", "midnight"));
  const page = await context.newPage();

  // 375px phone on primary route.
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await settled(page);
  expect(await gridColCount(page, '[data-kpi-grid="v4a"]')).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await assertTodayTouchTargets(page.locator('[data-today-strip="v4a"]'), "375px primary Today");

  // 820px coarse-pointer tablet: every actionable Today link (Today, Next event, Grade CTA, Last import) >= 44px and non-overlapping.
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await assertTodayTouchTargets(page.locator('[data-today-strip="v4a"]'), "820px coarse primary Today");

  // 820px coarse-pointer tablet across all Today edge states (closed, review+blocked, unavailable limits).
  await page.goto("/lab/app-shell/with-trades/states?design=premium");
  await settled(page);
  const strips = page.locator('[data-today-strip="v4a"]');
  const count = await strips.count();
  for (let i = 0; i < count; i++) {
    await assertTodayTouchTargets(strips.nth(i), `820px coarse Today state #${i + 1}`);
  }

  // 200% zoom equivalent of 1440×900 (720×450 CSS px): zero horizontal overflow.
  await page.goto("/lab/app-shell/with-trades?design=premium");
  await page.setViewportSize({ width: 720, height: 450 });
  await settled(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await context.close();
});

test.describe.serial("authenticated Dashboard isolation via loopback simulator", () => {
  test.skip(
    process.env.NEXT_PUBLIC_SUPABASE_URL !== endpoint || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== "placeholder-key",
    "Build and run with the CI loopback placeholders (http://127.0.0.1:54321).",
  );

  let db: Awaited<ReturnType<typeof gradingServer>>;

  test.beforeEach(async ({ context, baseURL }) => {
    db = await gradingServer();
    await context.addCookies([sessionCookie(baseURL!)]);
  });

  test.afterEach(async () => {
    await db?.close();
  });

  test("signed-in Dashboard never activates V4A even when data-design=premium is forced", async ({ page }) => {
    await setTheme(page, "midnight");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await settled(page);

    // V3 signed-in shell is active on authenticated `/`, while V4A lab preview stays off.
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(0);
    await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(0);

    // Even if a script forces data-design="premium" on <html>, useLabPremiumPreview() keeps V4A excluded.
    await page.evaluate(() => {
      document.documentElement.dataset.design = "premium";
    });
    await page.waitForTimeout(100);
    await expect(page.locator('[data-today-strip="v4a"]')).toHaveCount(0);
    await expect(page.locator('[data-kpi-grid="v4a"]')).toHaveCount(0);
  });
});
