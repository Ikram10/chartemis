import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import { settled } from "./settled";

const SCREENS_DIR = path.resolve(__dirname, "../../../design/screens");

async function hitRect(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const after = getComputedStyle(el, "::after");
    if (after.content === "none" || after.position !== "absolute") {
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }
    const bl = parseFloat(cs.borderLeftWidth) || 0;
    const bt = parseFloat(cs.borderTopWidth) || 0;
    const br = parseFloat(cs.borderRightWidth) || 0;
    const bb = parseFloat(cs.borderBottomWidth) || 0;
    const aLeft = r.left + bl + (parseFloat(after.left) || 0);
    const aTop = r.top + bt + (parseFloat(after.top) || 0);
    const aRight = r.right - br - (parseFloat(after.right) || 0);
    const aBottom = r.bottom - bb - (parseFloat(after.bottom) || 0);
    const left = Math.min(r.left, aLeft);
    const top = Math.min(r.top, aTop);
    const right = Math.max(r.right, aRight);
    const bottom = Math.max(r.bottom, aBottom);
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  });
}

function rectsOverlap(
  a: { left: number; right: number; top: number; bottom: number },
  b: { left: number; right: number; top: number; bottom: number },
) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

async function assertElementHit(locator: Locator, label: string, checkExpanded = true) {
  await locator.scrollIntoViewIfNeeded();
  const failures = await locator.evaluate(
    (el, expanded) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const rad = Math.min(Math.ceil(parseFloat(cs.borderTopLeftRadius) || 0), r.width / 4, r.height / 4);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pts: Array<[string, number, number]> = [
        ["center", (r.left + r.right) / 2, (r.top + r.bottom) / 2],
        ["left+1", r.left + 1, (r.top + r.bottom) / 2],
        ["right-1", r.right - 1, (r.top + r.bottom) / 2],
        ["top+1", (r.left + r.right) / 2, r.top + 1],
        ["bottom-1", (r.left + r.right) / 2, r.bottom - 1],
        ["top-left", r.left + Math.max(1, rad), r.top + Math.max(1, rad)],
        ["bottom-right", r.right - Math.max(1, rad), r.bottom - Math.max(1, rad)],
      ];

      if (expanded) {
        const after = getComputedStyle(el, "::after");
        if (after.content !== "none" && after.position === "absolute") {
          const bl = parseFloat(cs.borderLeftWidth) || 0;
          const bt = parseFloat(cs.borderTopWidth) || 0;
          const br = parseFloat(cs.borderRightWidth) || 0;
          const bb = parseFloat(cs.borderBottomWidth) || 0;
          const left = Math.min(r.left, r.left + bl + (parseFloat(after.left) || 0));
          const top = Math.min(r.top, r.top + bt + (parseFloat(after.top) || 0));
          const right = Math.max(r.right, r.right - br - (parseFloat(after.right) || 0));
          const bottom = Math.max(r.bottom, r.bottom - bb - (parseFloat(after.bottom) || 0));
          const xs = [left + 1, (left + right) / 2, right - 1];
          const ys = [top + 1, (top + bottom) / 2, bottom - 1];
          for (const x of xs) {
            for (const y of ys) {
              pts.push([`hit(${Math.round(x)},${Math.round(y)})`, x, y]);
            }
          }
        }
      }

      const bad: string[] = [];
      for (const [name, x, y] of pts) {
        if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
        const hit = document.elementFromPoint(x, y);
        if (!hit || (hit !== el && !el.contains(hit))) {
          const got = hit ? `${hit.tagName.toLowerCase()}[aria-label="${hit.getAttribute("aria-label") ?? ""}"]` : "null";
          bad.push(`${name}@(${x.toFixed(1)},${y.toFixed(1)}) -> ${got}`);
        }
      }
      return bad;
    },
    checkExpanded,
  );
  expect(failures, `${label} elementFromPoint failures`).toEqual([]);
}

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme} desktop 1440 & 1920: relocated 32px header account selector, simplified toolbar, eligibility & axe`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/app-shell/with-trades?design=premium");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    await settled(page);

    // Strictly ONE mounted AccountSelector: inside <header>, zero inside PageHeader toolbar.
    const header = page.locator("header").first();
    const trigger = header.locator('[data-slot="account-selector-trigger"]');
    await expect(trigger).toHaveCount(1);
    await expect(page.locator('[data-slot="account-selector-trigger"]')).toHaveCount(1);
    await expect(trigger).toHaveCSS("height", "32px");
    await expect(trigger).toContainText("All accounts");

    // Simplified toolbar has no duplicate account selector and no leading orphan divider.
    const toolbar = page.locator("#page-view-controls");
    await expect(toolbar.locator('[data-slot="account-selector-trigger"]')).toHaveCount(0);
    const firstChildIsDivider = await toolbar.evaluate((el) => el.firstElementChild?.classList.contains("toolbar-divider") ?? false);
    expect(firstChildIsDivider).toBe(false);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const headerAxe = await new AxeBuilder({ page }).include('[data-slot="top-bar"]').include("#page-view-controls").analyze();
    expect(headerAxe.violations).toEqual([]);

    // 1920x1080 check.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(trigger).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // Full-page axe check on /lab/dashboard?design=premium.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/dashboard?design=premium");
    await settled(page);
    const fullAxe = await new AxeBuilder({ page }).analyze();
    expect(fullAxe.violations).toEqual([]);

    // Eligible sibling routes mount strictly 1 header selector.
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const route of [
      "/lab/dashboard?design=premium",
      "/lab/app-shell/trades/day?design=premium",
      "/lab/app-shell/reports/performance?design=premium",
      "/lab/app-shell/notebook/trade?design=premium",
      "/lab/progress?design=premium",
    ]) {
      await page.goto(route);
      await expect(page.locator("header").first().locator('[data-slot="account-selector-trigger"]'), route).toHaveCount(1);
      await expect(page.locator('[data-slot="account-selector-trigger"]'), route).toHaveCount(1);
    }

    // Excluded routes mount ZERO global header account selectors.
    for (const route of [
      "/lab/app-shell/notebook/templates?design=premium",
      "/lab/grade?design=premium",
      "/lab/app-shell/trade/19-nov?design=premium",
      "/lab/settings/risk?design=premium",
      "/lab/models/slq/rules?design=premium",
      "/lab/app-shell/day?design=premium",
      "/lab/add-trade?design=premium",
      "/lab/app-shell?design=premium",
    ]) {
      await page.goto(route);
      await expect(page.locator("header").first().locator('[data-slot="account-selector-trigger"]'), route).toHaveCount(0);
    }

    // Backtesting: shows non-interactive scope pill and ZERO live account selectors in header.
    await page.goto("/lab/app-shell/backtest?design=premium");
    await expect(page.locator("header").first().locator('[data-slot="backtest-scope-pill"]')).toContainText("Backtest · In R");
    await expect(page.locator("header").first().locator('[data-slot="account-selector-trigger"]')).toHaveCount(0);

    // Backtesting Compare preserves its local in-page Compare filter without polluting TopBar.
    await page.goto("/lab/app-shell/backtest/compare?design=premium");
    await expect(page.locator("header").first().locator('[data-slot="account-selector-trigger"]')).toHaveCount(0);

    // Loading state renders SelectorSkeleton inside TopBar.
    await page.goto("/lab/app-shell/loading?design=premium");
    await expect(page.locator("header").first().locator('[data-slot="skeleton"]')).toHaveCount(1);
  });

  test(`${theme} interactive mixed-currency, >8 search, metadata deduplication, Privacy masking, Cancel/Escape & no live writes`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });

    const postRequests: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "POST") postRequests.push(req.url());
    });

    await page.goto("/lab/app-shell/selector/many?design=premium");
    await settled(page);

    const trigger = page.locator("header").first().locator('[data-slot="account-selector-trigger"]');
    await expect(trigger).toContainText("2 accounts");
    await expect(trigger).toContainText("Mixed");
    await expect(page.getByText(/Money view is off/)).toBeVisible();

    // Open dropdown -> searchable (>8 accounts), scaled baseBalance, deduplicated metadata, long name, archived toggle.
    await trigger.click();
    const search = page.getByRole("searchbox", { name: "Filter accounts" });
    await expect(search).toBeVisible();

    // Deduplication: FTMO 100k · Challenge does not repeat "Challenge" or "$100k"; FTMO Funded distinguishes Scaled $125k.
    const popover = page.locator('[data-slot="popover-content"]');
    await expect(popover).toContainText("FTMO 100k · Challenge");
    await expect(popover).toContainText("Scaled $125k");
    await expect(popover).toContainText("Alpha Capital Group 200k Swing Evaluation · Account #04");
    await expect(popover).toContainText("Broker EUR");

    // Search filters accounts and reveals matching archived accounts.
    await search.fill("Old GBP");
    await expect(popover).toContainText("Old GBP Evaluation");
    await expect(popover).toContainText("Archived");
    await search.fill("zzzz-no-match");
    await expect(popover).toContainText(/No accounts match.*zzzz-no-match/);
    await search.fill("");

    // Cancel discards unapplied draft edits and restores focus to trigger.
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Cancel" }).click();
    await expect(popover).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toContainText("2 accounts");
    await expect(page.getByText(/Money view is off/)).toBeVisible();

    // Escape also discards unapplied draft edits.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toContainText("2 accounts");

    // Apply single USD account -> removes Mixed badge & MixedNotice, enables $ unit!
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(popover).toBeHidden();
    await expect(trigger).toContainText("FTMO 100k · Challenge");
    await expect(trigger).not.toContainText("Mixed");
    await expect(page.getByText(/Money view is off/)).toHaveCount(0);

    // Select scaled account + toggle Privacy ON -> monetary amounts masked in dropdown AND accessible trigger label/title!
    await trigger.click();
    await popover.getByRole("checkbox", { name: /FTMO 100k · Challenge/ }).click();
    await popover.getByRole("checkbox", { name: /FTMO Funded/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(trigger).toHaveAttribute("aria-label", /\$100k/);
    await expect(trigger).toHaveAttribute("aria-label", /Scaled \$125k/);

    await page.getByRole("button", { name: "Privacy: hide money and size" }).click();
    await expect(trigger).not.toHaveAttribute("aria-label", /\$100k|\$125k/);
    await expect(trigger).not.toHaveAttribute("title", /\$100k|\$125k/);
    await trigger.click();
    await expect(popover).not.toContainText("$100k");
    await expect(popover).not.toContainText("$125k");
    await expect(popover).not.toContainText("£10k");
    await page.keyboard.press("Escape");

    // Preserve applied selection across Premium switch toggles on the same screen.
    await page.evaluate(() => {
      delete document.documentElement.dataset.design;
    });
    const inlineTrigger = page.locator("#page-view-controls").locator('[data-slot="account-selector-trigger"]');
    await expect(inlineTrigger).toContainText("FTMO Funded");
    await page.evaluate(() => {
      document.documentElement.dataset.design = "premium";
    });
    await expect(trigger).toContainText("FTMO Funded");

    // Zero account-selection POSTs and no chartemis.accounts cookie writes.
    expect(postRequests).toEqual([]);
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === "chartemis.accounts")).toBeUndefined();
  });

  test(`${theme} responsive matrix (375x812, 375x667, 820x1180, 959/960 coarse, 1024x768, 1279/1280) & mobile 375px drawer capture`, async ({ browser }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
    });
    await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
    const page = await context.newPage();

    try {
      await page.goto("/lab/app-shell/selector/many?design=premium");
      await settled(page);

      const header = page.locator("header").first();
      const trigger = header.locator('[data-slot="account-selector-trigger"]');
      const menuBtn = page.getByRole("button", { name: "Open the menu" });
      const themeBtn = page.getByRole("button", { name: "Switch theme" });
      const accountBtn = page.getByRole("button", { name: "Account menu" });

      // 375x812: 56px header, mark-only logo (wordmark hidden), compact Account trigger with >=44px hit & zero overlap.
      await expect(header).toHaveCSS("height", "56px");
      await expect(header.locator(".type-wordmark")).toBeHidden();
      await expect(trigger).toHaveCSS("height", "32px");
      await expect(trigger).toContainText("2 accounts");
      await expect(trigger).toContainText("Mixed");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      const controls375 = [
        ["Menu", menuBtn],
        ["AccountTrigger", trigger],
        ["Theme", themeBtn],
        ["AccountMenu", accountBtn],
      ] as const;
      const rects375 = [];
      for (const [label, loc] of controls375) {
        await expect(loc).toBeVisible();
        const r = await hitRect(loc);
        expect(r.width, `375 ${label} width`).toBeGreaterThanOrEqual(44);
        expect(r.height, `375 ${label} height`).toBeGreaterThanOrEqual(44);
        rects375.push([label, r] as const);
        await assertElementHit(loc, `375 ${label}`);
      }
      for (let i = 0; i < rects375.length - 1; i++) {
        expect(rectsOverlap(rects375[i]![1], rects375[i + 1]![1]), `375 ${rects375[i]![0]} vs ${rects375[i + 1]![0]}`).toBe(false);
      }

      // Open account dropdown at 375x812 -> fits viewport, capture screenshot once fade-in settles (Midnight & Marble).
      await trigger.click();
      const popover = page.locator('[data-slot="popover-content"]');
      await expect(popover).toBeVisible();
      await expect(popover).toHaveCSS("opacity", "1");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      mkdirSync(SCREENS_DIR, { recursive: true });
      writeFileSync(path.join(SCREENS_DIR, `premium-header-account-375__${theme}.png`), await page.screenshot({ fullPage: false }));

      // Select long account name at 375px -> stays truncated with 0px overflow.
      await popover.getByRole("checkbox", { name: /FTMO 100k · Challenge/ }).click();
      await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
      await popover.getByRole("checkbox", { name: /Alpha Capital Group 200k Swing Evaluation/ }).click();
      await popover.getByRole("button", { name: "Apply" }).click();
      await expect(trigger).toContainText("Alpha Capital Group");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // Session & Streak remain accessible inside the 320px mobile drawer on 375x812 and 375x667.
      await page.setViewportSize({ width: 375, height: 667 });
      await menuBtn.click();
      const drawer = page.getByRole("dialog", { name: "Menu" });
      await expect(drawer.locator('[aria-label="Session and streak"]')).toBeVisible();
      await expect(drawer.locator('[aria-label="Session and streak"]')).toContainText("London Lull");
      await expect(drawer.locator('[aria-label="Session and streak"]')).toContainText("13");
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // 820x1180 coarse tablet: full logo + Account trigger + Session + Streak + Theme + Account menu, 0px overflow.
      await page.setViewportSize({ width: 820, height: 1180 });
      await expect(header).toHaveCSS("height", "56px");
      await expect(header).toHaveCSS("position", "static");
      await expect(header.locator(".type-wordmark")).toBeVisible();
      await assertElementHit(trigger, "820 coarse AccountTrigger");
      await assertElementHit(themeBtn, "820 coarse Theme");
      await assertElementHit(accountBtn, "820 coarse AccountMenu");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // 959 -> 960 coarse boundary: 64px header + 68px rail + single mounted Account trigger.
      await page.setViewportSize({ width: 959, height: 900 });
      await expect(header).toHaveCSS("height", "56px");
      await page.setViewportSize({ width: 960, height: 900 });
      await expect(header).toHaveCSS("height", "64px");
      await expect(page.locator('[data-slot="account-selector-trigger"]')).toHaveCount(1);
      await assertElementHit(trigger, "960 coarse AccountTrigger");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // 1024x768, 1279, 1280 boundaries: single mounted selector persists selection, 0px overflow.
      for (const size of [
        { width: 1024, height: 768 },
        { width: 1279, height: 900 },
        { width: 1280, height: 900 },
      ]) {
        await page.setViewportSize(size);
        await expect(trigger).toContainText("Alpha Capital Group");
        await expect(page.locator('[data-slot="account-selector-trigger"]')).toHaveCount(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      }
    } finally {
      await context.close();
    }
  });
}

test("switch OFF keeps AccountSelector inside PageHeader and never mounts it in TopBar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/app-shell/with-trades");
  await expect(page.locator("html")).not.toHaveAttribute("data-design");
  await expect(page.locator("header").first().locator('[data-slot="account-selector-trigger"]')).toHaveCount(0);
  await expect(page.locator("#page-view-controls").locator('[data-slot="account-selector-trigger"]')).toHaveCount(1);
});

test("P1 regression: intermediate widths (639/640, 667, 700, 720, 767/768, 820px coarse) have zero header overlap and clickable Accounts", async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ viewport: { width: 640, height: 900 }, hasTouch: true });
  const page = await context.newPage();
  try {
    await page.goto("/lab/app-shell/selector/many?design=premium");
    await settled(page);

    const header = page.locator('[data-slot="top-bar"]');
    const trigger = header.locator('[data-slot="account-selector-trigger"]');
    const popover = page.locator('[data-slot="popover-content"]');

    // Select both long name + GBP so trigger shows mixed selection and then also test long single name.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /FTMO 100k · Challenge/ }).click();
    await popover.getByRole("checkbox", { name: /Alpha Capital Group 200k Swing Evaluation/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(trigger).toContainText("2 accounts");
    await expect(trigger).toContainText("Mixed");

    for (const width of [639, 640, 667, 700, 720, 767, 768, 820]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
        `overflow at ${width}px`,
      ).toBe(true);

      const triggerRect = await hitRect(trigger);
      expect(triggerRect.height, `${width}px trigger height`).toBeGreaterThanOrEqual(44);
      expect(triggerRect.width, `${width}px trigger width`).toBeGreaterThanOrEqual(44);
      await assertElementHit(trigger, `${width}px coarse AccountTrigger`);

      if (width >= 768) {
        const sessionBtn = header.locator("button[aria-label^='Session:']").first();
        await expect(sessionBtn).toBeVisible();
        expect(rectsOverlap(triggerRect, await hitRect(sessionBtn)), `${width}px trigger vs Session overlap`).toBe(false);
      }

      // Real click must open the account popover (never intercepted by Session).
      await trigger.click();
      await expect(popover, `${width}px popover open`).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(popover).toBeHidden();
    }
  } finally {
    await context.close();
  }
});

test("P1 regression: money mode, mixed-currency fallback, GBP mismatch & USD recovery stay consistent across figures and mobile View", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const { route, usdSample, rSample } of [
    { route: "/lab/dashboard?design=premium", usdSample: "+$10,554.45", rSample: "+10.57R" },
    { route: "/lab/trades/day?design=premium", usdSample: "$", rSample: "R" },
    { route: "/lab/reports/performance?design=premium", usdSample: "+$10,554.45", rSample: "+10.57R" },
  ]) {
    await page.goto(route);
    await settled(page);

    const main = page.locator("main");
    const trigger = page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]');
    const popover = page.locator('[data-slot="popover-content"]');
    const usdRadio = page.locator('#page-view-controls [role="radio"][aria-label="Account currency (USD)"]');
    const rRadio = page.locator('#page-view-controls [role="radio"][aria-label="R multiple"]');

    // 1. Activate Account currency ($) while single-currency USD is selected.
    await usdRadio.click();
    await expect(usdRadio, `${route} USD radio checked`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} renders USD figure`).toContainText(usdSample);
    if (route.includes("/lab/dashboard")) {
      await expect(main).toContainText("Net P&L");
    }

    // 2. Apply USD + GBP together (Mixed): money disables, R activates, zero $ amounts remain in <main>.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();

    await expect(trigger, route).toContainText("All accounts");
    await expect(trigger, route).toContainText("Mixed");
    await expect(page.getByText(/Money view is off: these accounts use USD and GBP/), route).toBeVisible();
    await expect(page.locator('#page-view-controls [role="radio"][aria-label*="off:"]').first(), `${route} disabled money radio`).toBeDisabled();
    await expect(rRadio, `${route} R checked under mixed`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} falls back to R`).toContainText(rSample);
    if (route.includes("/lab/dashboard")) {
      await expect(main).toContainText("Net R");
      await expect(main).not.toContainText("Net P&L");
    }
    const mixedMainText = (await main.textContent()) ?? "";
    expect(mixedMainText, `${route} mixed has no USD $ figures`).not.toMatch(/[$£]\d/);

    // 3. Apply GBP alone: lab fixture data is USD-only, so money stays off in R — neither stale $ nor fake £ amounts appear.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();

    await expect(trigger, route).toContainText("Personal · Sample");
    await expect(page.getByText(/Money view is off: sample figures are in USD, not GBP/), route).toBeVisible();
    await expect(page.locator('#page-view-controls [role="radio"][aria-label*="off:"]').first(), `${route} disabled GBP money radio`).toBeDisabled();
    await expect(rRadio, `${route} R checked under GBP mismatch`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} stays in R under GBP`).toContainText(rSample);
    const gbpMainText = (await main.textContent()) ?? "";
    expect(gbpMainText, `${route} GBP has no stale $ or relabeled £ figures`).not.toMatch(/[$£]\d/);

    // 4. Single-currency recovery back to FTMO 100k (USD): stored money mode recovers automatically.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /FTMO 100k/ }).click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();

    await expect(page.getByText(/Money view is off/), route).toHaveCount(0);
    await expect(usdRadio, `${route} USD radio re-enabled`).toBeEnabled();
    await expect(usdRadio, `${route} USD radio auto-recovered`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} recovers USD figure`).toContainText(usdSample);
    if (route.includes("/lab/dashboard")) {
      await expect(main).toContainText("Net P&L");
    }
  }

  // Mobile (375x812): collapsed View button tracks effective mode ($ -> R on mixed -> R on GBP -> $ on USD recovery).
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of [
    "/lab/dashboard?design=premium",
    "/lab/trades/day?design=premium",
    "/lab/reports/performance?design=premium",
  ]) {
    await page.goto(route);
    await settled(page);

    const viewBtn = page.locator('button[aria-controls="page-view-controls"]:visible');
    const trigger = page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]');
    const popover = page.locator('[data-slot="popover-content"]');

    // Activate money mode from the folded View drawer, then collapse View.
    await viewBtn.click();
    await page.locator('#page-view-controls [role="radio"][aria-label="Account currency (USD)"]').click();
    await viewBtn.click();
    await expect(viewBtn, `${route} mobile View shows $`).toContainText("· $");

    // Mixed (USD + GBP) -> collapsed View updates to R.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(viewBtn, `${route} mobile View falls back to R on mixed`).toContainText("· R");
    await expect(viewBtn, `${route} mobile View drops $ on mixed`).not.toContainText("· $");

    // GBP alone -> collapsed View stays R (no $ or £).
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(viewBtn, `${route} mobile View stays R on GBP`).toContainText("· R");
    await expect(viewBtn).not.toContainText("· $");
    await expect(viewBtn).not.toContainText("· £");

    // Back to USD -> collapsed View recovers $.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /FTMO 100k/ }).click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(viewBtn, `${route} mobile View recovers $ on USD`).toContainText("· $");
  }

  // Progress has only a Privacy toggle (no currency unit switch): Mixed badge appears in header without a spurious money-view notice.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/progress?design=premium");
  await settled(page);
  const progressTrigger = page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]');
  await progressTrigger.click();
  const progressPopover = page.locator('[data-slot="popover-content"]');
  await progressPopover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
  await progressPopover.getByRole("button", { name: "Apply" }).click();
  await expect(progressTrigger).toContainText("Mixed");
  await expect(page.getByText(/Money view is off/)).toHaveCount(0);
});

test("P1 regression: percent mode (% -> R -> R -> %) stays aligned across selector, mobile View label and figures on Dashboard, Trades and Reports", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const { route, pctSample, rSample } of [
    { route: "/lab/dashboard?design=premium", pctSample: "+10.55%", rSample: "+10.57R" },
    { route: "/lab/trades/day?design=premium", pctSample: "+10.55%", rSample: "+10.57R" },
    { route: "/lab/reports/performance?design=premium", pctSample: "+10.55%", rSample: "+10.57R" },
  ]) {
    await page.goto(route);
    await settled(page);

    const main = page.locator("main");
    const trigger = page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]');
    const popover = page.locator('[data-slot="popover-content"]');
    const pctRadio = page.locator('#page-view-controls [role="radio"][aria-label="Percent of starting balance"]');
    const rRadio = page.locator('#page-view-controls [role="radio"][aria-label="R multiple"]');

    // 1. Activate % on USD.
    await pctRadio.click();
    await expect(pctRadio, `${route} % checked`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} renders % figure`).toContainText(pctSample);

    // 2. Mixed USD + GBP -> % disables, R activates, figures fall back to +10.57R.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();

    await expect(page.locator('#page-view-controls [role="radio"][aria-label^="Percent of starting balance (off:"]'), `${route} % disabled on mixed`).toBeDisabled();
    await expect(rRadio, `${route} R checked on mixed`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} falls back to R on mixed`).toContainText(rSample);
    await expect(main, `${route} hides net % on mixed`).not.toContainText(pctSample);

    // 3. GBP alone -> % stays disabled, R stays active, figures remain in R.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();

    await expect(page.locator('#page-view-controls [role="radio"][aria-label^="Percent of starting balance (off:"]'), `${route} % disabled on GBP`).toBeDisabled();
    await expect(rRadio, `${route} R checked on GBP`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} stays in R on GBP`).toContainText(rSample);
    await expect(main, `${route} hides net % on GBP`).not.toContainText(pctSample);

    // 4. Return to USD -> % re-enables and recovers automatically.
    await trigger.click();
    await popover.getByRole("checkbox", { name: /FTMO 100k/ }).click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();

    await expect(pctRadio, `${route} % re-enabled on USD`).toBeEnabled();
    await expect(pctRadio, `${route} % auto-recovered on USD`).toHaveAttribute("aria-checked", "true");
    await expect(main, `${route} recovers % figure`).toContainText(pctSample);
  }

  // Mobile (375x812): collapsed View label tracks % -> R -> R -> %.
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of [
    "/lab/dashboard?design=premium",
    "/lab/trades/day?design=premium",
    "/lab/reports/performance?design=premium",
  ]) {
    await page.goto(route);
    await settled(page);

    const viewBtn = page.locator('button[aria-controls="page-view-controls"]:visible');
    const trigger = page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]');
    const popover = page.locator('[data-slot="popover-content"]');

    await viewBtn.click();
    await page.locator('#page-view-controls [role="radio"][aria-label="Percent of starting balance"]').click();
    await viewBtn.click();
    await expect(viewBtn, `${route} mobile View shows %`).toContainText("· %");

    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(viewBtn, `${route} mobile View falls back to R on mixed`).toContainText("· R");
    await expect(viewBtn, `${route} mobile View drops % on mixed`).not.toContainText("· %");

    await trigger.click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(viewBtn, `${route} mobile View stays R on GBP`).toContainText("· R");
    await expect(viewBtn, `${route} mobile View drops % on GBP`).not.toContainText("· %");

    await trigger.click();
    await popover.getByRole("checkbox", { name: /FTMO 100k/ }).click();
    await popover.getByRole("checkbox", { name: /Personal · Sample/ }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect(viewBtn, `${route} mobile View recovers % on USD`).toContainText("· %");
  }
});

test("P2 regression: drawer Shift+Tab & Tab cycle cleanly at 375, 640, 820 and 959px without stalling on hidden elements", async ({ page }) => {
  for (const width of [375, 640, 820, 959]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/lab/dashboard?design=premium");
    await settled(page);

    const openBtn = page.getByRole("button", { name: "Open the menu" });
    await openBtn.click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    const addTrade = drawer.getByRole("link", { name: "Add trade" });
    await expect(addTrade).toBeFocused();

    // Reverse Tab from Add trade must move to a visible focusable control (never stall on hidden Session/Streak).
    await page.keyboard.press("Shift+Tab");
    const afterShiftTab = await drawer.evaluate((el) => {
      const a = document.activeElement as HTMLElement | null;
      return Boolean(a && el.contains(a) && a.getClientRects().length > 0 && a.textContent?.trim() !== "Add trade");
    });
    expect(afterShiftTab, `${width}px Shift+Tab moved to visible control`).toBe(true);

    // Forward Tab returns cleanly to Add trade.
    await page.keyboard.press("Tab");
    await expect(addTrade, `${width}px Tab returned to Add trade`).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(openBtn).toBeFocused();
  }
});

test("P2 regression: Show/Hide archived has 44px touch target & scrolls cleanly at 375x667 coarse", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true });
  const page = await context.newPage();
  try {
    await page.goto("/lab/app-shell/selector/many?design=premium");
    await settled(page);

    const trigger = page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]');
    await trigger.click();
    const popover = page.locator('[data-slot="popover-content"]');
    const showArchived = popover.getByRole("button", { name: /Show archived/ });
    await showArchived.scrollIntoViewIfNeeded();
    const showRect = await hitRect(showArchived);
    expect(showRect.height, "375x667 Show archived height").toBeGreaterThanOrEqual(44);
    await showArchived.click();

    const hideArchived = popover.getByRole("button", { name: "Hide archived" });
    await expect(hideArchived).toBeVisible();
    await expect(popover).toContainText("Old GBP Evaluation");
    const hideRect = await hitRect(hideArchived);
    expect(hideRect.height, "375x667 Hide archived height").toBeGreaterThanOrEqual(44);
    await hideArchived.click();
    await expect(popover.getByRole("button", { name: /Show archived/ })).toBeVisible();
  } finally {
    await context.close();
  }
});

test("P2 regression: complete route eligibility (with-account, today/news, empty titled, lab/backtest/*)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const route of [
    "/lab/app-shell/with-account?design=premium",
    "/lab/app-shell/today/news?design=premium",
    "/lab/empty/dashboard?design=premium",
  ]) {
    await page.goto(route);
    const trigger = page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]');
    await expect(trigger, route).toHaveCount(1);
    await expect(trigger, route).toHaveCSS("height", "32px");
    await expect(page.locator('[data-slot="account-selector-trigger"]'), route).toHaveCount(1);
  }

  for (const route of [
    "/lab/backtest/session?design=premium",
    "/lab/backtest/session/partials?design=premium",
    "/lab/backtest/compare?design=premium",
  ]) {
    await page.goto(route);
    await expect(page.locator('[data-slot="top-bar"]').locator('[data-slot="backtest-scope-pill"]'), route).toHaveCount(1);
    await expect(page.locator('[data-slot="top-bar"]').locator('[data-slot="account-selector-trigger"]'), route).toHaveCount(0);
  }
});
