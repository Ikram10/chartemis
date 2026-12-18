import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import { settled } from "./settled";

const SPECIMEN = "/lab/system/controls";

/**
 * Effective hit-box rect: union of the element's border box and any absolutely positioned ::after
 * touch target (positioned relative to the element's padding box, inside its borders).
 */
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

/**
 * Real browser hit test via document.elementFromPoint().
 * Checks visible edges (including 1–3px inside right/left/top/bottom) and, when checkExpanded is
 * true, samples the full expanded ::after hit box to ensure neighbouring controls never intercept taps.
 */
async function assertElementHit(locator: Locator, label: string, checkExpanded = false) {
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
        ["left+2", r.left + 2, (r.top + r.bottom) / 2],
        ["left+3", r.left + 3, (r.top + r.bottom) / 2],
        ["right-1", r.right - 1, (r.top + r.bottom) / 2],
        ["right-2", r.right - 2, (r.top + r.bottom) / 2],
        ["right-3", r.right - 3, (r.top + r.bottom) / 2],
        ["top+1", (r.left + r.right) / 2, r.top + 1],
        ["top+2", (r.left + r.right) / 2, r.top + 2],
        ["top+3", (r.left + r.right) / 2, r.top + 3],
        ["bottom-1", (r.left + r.right) / 2, r.bottom - 1],
        ["bottom-2", (r.left + r.right) / 2, r.bottom - 2],
        ["bottom-3", (r.left + r.right) / 2, r.bottom - 3],
        ["top-left", r.left + Math.max(1, rad), r.top + Math.max(1, rad)],
        ["top-right", r.right - Math.max(1, rad), r.top + Math.max(1, rad)],
        ["bottom-left", r.left + Math.max(1, rad), r.bottom - Math.max(1, rad)],
        ["bottom-right", r.right - Math.max(1, rad), r.bottom - Math.max(1, rad)],
      ];

      if (expanded) {
        const after = getComputedStyle(el, "::after");
        let left = r.left;
        let top = r.top;
        let right = r.right;
        let bottom = r.bottom;
        if (after.content !== "none" && after.position === "absolute") {
          const bl = parseFloat(cs.borderLeftWidth) || 0;
          const bt = parseFloat(cs.borderTopWidth) || 0;
          const br = parseFloat(cs.borderRightWidth) || 0;
          const bb = parseFloat(cs.borderBottomWidth) || 0;
          left = Math.min(left, r.left + bl + (parseFloat(after.left) || 0));
          top = Math.min(top, r.top + bt + (parseFloat(after.top) || 0));
          right = Math.max(right, r.right - br - (parseFloat(after.right) || 0));
          bottom = Math.max(bottom, r.bottom - bb - (parseFloat(after.bottom) || 0));
        }
        const xs = [left + 1, left + (right - left) * 0.25, (left + right) / 2, left + (right - left) * 0.75, right - 1];
        const ys = [top + 1, top + (bottom - top) * 0.25, (top + bottom) / 2, top + (bottom - top) * 0.75, bottom - 1];
        for (const x of xs) {
          for (const y of ys) {
            pts.push([`hit(${Math.round(x)},${Math.round(y)})`, x, y]);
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
  test(`${theme} desktop: promoted live Option B scale matches PR #224 parity and passes axe`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SPECIMEN);
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", theme);
    await expect(html).not.toHaveAttribute("data-design");
    await settled(page);

    // Promoted live defaults: 12px panel radius & Variant C §B typography (no data-design needed).
    expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--ct-radius-panel").trim())).toBe("12px");
    await expect(page.locator(".card-surface").first()).toHaveCSS("border-top-left-radius", "12px");
    await expect(page.locator("h1.type-page-title")).toHaveCSS("font-size", "26px");
    await expect(page.locator("h1.type-page-title")).toHaveCSS("line-height", "34px");
    await expect(page.locator(".type-kpi-hero")).toHaveCSS("line-height", "48px");
    await expect(page.locator(".type-kpi")).toHaveCSS("font-size", "30px");
    await expect(page.locator(".type-card-title").first()).toHaveCSS("font-size", "16px");
    await expect(page.locator(".note-prose")).toHaveCSS("font-size", "16px");
    await expect(page.locator(".note-prose")).toHaveCSS("line-height", "26px");

    // Option B revised compact desktop control sizes (13px medium button/toolbar text, 14px input text).
    await expect(page.getByTestId("btn-primary")).toHaveCSS("height", "32px");
    await expect(page.getByTestId("btn-primary")).toHaveCSS("font-size", "13px");
    await expect(page.getByTestId("btn-primary")).toHaveCSS("font-weight", "500");
    await expect(page.getByTestId("btn-secondary")).toHaveCSS("height", "30px");
    await expect(page.getByTestId("btn-secondary")).toHaveCSS("font-size", "13px");
    await expect(page.getByTestId("btn-outline")).toHaveCSS("height", "30px");
    await expect(page.getByTestId("btn-toolbar")).toHaveCSS("height", "28px");
    await expect(page.getByTestId("btn-toolbar")).toHaveCSS("font-size", "13px");
    await expect(page.getByTestId("btn-grade")).toHaveCSS("height", "26px");
    await expect(page.getByTestId("btn-icon")).toHaveCSS("height", "28px");
    await expect(page.getByTestId("btn-icon")).toHaveCSS("width", "28px");
    await expect(page.getByTestId("input-text")).toHaveCSS("height", "32px");
    await expect(page.getByTestId("input-text")).toHaveCSS("font-size", "14px");
    await expect(page.getByTestId("input-numeric")).toHaveCSS("font-variant-numeric", "tabular-nums");
    await expect(page.getByTestId("select-default")).toHaveCSS("height", "32px");
    await expect(page.getByTestId("select-default")).toHaveCSS("font-size", "14px");
    await expect(page.getByTestId("tabs-segmented")).toHaveCSS("height", "30px");
    await expect(page.getByTestId("toggle-default")).toHaveCSS("height", "30px");
    await expect(page.getByTestId("toggle-default")).toHaveCSS("font-size", "13px");
    const textareaHeight = await page.getByTestId("textarea-default").evaluate((el) => el.getBoundingClientRect().height);
    expect(textareaHeight).toBeGreaterThanOrEqual(112);

    // Individual content tab triggers reach 36px desktop height with 13px medium text.
    const lineTabs = page.getByTestId("tabs-line").getByRole("tab");
    const lineTabCount = await lineTabs.count();
    expect(lineTabCount).toBe(3);
    for (let i = 0; i < lineTabCount; i++) {
      const box = await lineTabs.nth(i).evaluate((el) => el.getBoundingClientRect());
      expect(box.height, `line tab ${i} height`).toBeGreaterThanOrEqual(36);
      expect(box.width, `line tab ${i} width`).toBeGreaterThanOrEqual(36);
    }

    // Clean 2px focus outline on content tabs (N13) and zero horizontal overflow.
    const firstTab = lineTabs.first();
    await firstTab.focus();
    await expect(firstTab).toHaveCSS("outline-width", "2px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // Axe accessibility check with Premium active.
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    // Lab switch remains functional for V3 and never leaks onto live routes.
    await page.goto(`${SPECIMEN}?design=premium`);
    await expect(html).toHaveAttribute("data-design", "premium");
    await page.goto("/sign-in?design=premium");
    await expect(html).not.toHaveAttribute("data-design");
    expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--ct-radius-panel").trim())).toBe("12px");

    // Desktop real-screen edge hit tests for Account transactions (Edit/Delete), Trade nav (Older/Newer), and Notebook search (32px).
    await page.goto("/lab/settings/accounts/ftmo-100k", { waitUntil: "networkidle" });
    await assertElementHit(page.locator("button[aria-label^='Edit the ']").first(), "desktop Account Edit");
    await assertElementHit(page.locator("button[aria-label^='Delete the ']").first(), "desktop Account Delete");

    await page.goto("/lab/app-shell/trade/17-nov", { waitUntil: "networkidle" });
    await assertElementHit(page.getByRole("link", { name: "Older trade" }), "desktop Older trade");
    await assertElementHit(page.getByRole("link", { name: "Newer trade" }), "desktop Newer trade");

    await page.goto("/lab/app-shell/notebook/trade", { waitUntil: "networkidle" });
    await expect(page.getByPlaceholder("Search notes")).toHaveCSS("height", "32px");

    // Compact chart metric selectors keep 13px desktop text under Option B.
    await page.goto("/lab/app-shell/reports/performance", { waitUntil: "networkidle" });
    const desktopMetricSelects = page.locator('[data-slot="select-trigger"][data-size="sm"]');
    await expect(desktopMetricSelects).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(desktopMetricSelects.nth(i)).toHaveCSS("font-size", "13px");
    }

    // Account settings inputs/selects use 32px desktop height; Backtest +1d uses 28px desktop toolbar height.
    await page.goto("/lab/settings/accounts/ftmo-100k/edit", { waitUntil: "networkidle" });
    await expect(page.locator("#acc-name")).toHaveCSS("height", "32px");
    await expect(page.locator("#acc-balance")).toHaveCSS("height", "32px");
    await expect(page.locator("#acc-type")).toHaveCSS("height", "32px");

    await page.goto("/lab/app-shell/backtest/apr", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "+1d: next market day" })).toHaveCSS("height", "28px");
  });

  for (const device of [
    { label: "mobile 375px", width: 375, height: 812, hasTouch: true },
    { label: "coarse tablet 820px", width: 820, height: 1180, hasTouch: true },
  ] as const) {
    test(`${theme} ${device.label}: 44x44px touch targets, 16px inputs, no hit-area overlap, and 0px overflow`, async ({ browser }) => {
      test.setTimeout(60_000);
      const context = await browser.newContext({
        viewport: { width: device.width, height: device.height },
        hasTouch: device.hasTouch,
      });
      await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
      const page = await context.newPage();

      try {
        await page.goto(SPECIMEN);
        await expect(page.locator("html")).not.toHaveAttribute("data-design");

        // 44px touch inputs with 16px font size (no iOS zoom) and 10px radius.
        await expect(page.getByTestId("input-text")).toHaveCSS("height", "44px");
        await expect(page.getByTestId("input-text")).toHaveCSS("font-size", "16px");
        await expect(page.getByTestId("input-text")).toHaveCSS("border-top-left-radius", "10px");
        await expect(page.getByTestId("select-default")).toHaveCSS("height", "44px");
        await expect(page.getByTestId("select-default")).toHaveCSS("font-size", "16px");

        // Buttons (including xs) & toggle reach >= 44x44px.
        for (const id of ["btn-primary", "btn-secondary", "btn-toolbar", "btn-grade", "toggle-default"]) {
          const r = await hitRect(page.getByTestId(id));
          expect(r.height, `${id} height`).toBeGreaterThanOrEqual(44);
          expect(r.width, `${id} width`).toBeGreaterThanOrEqual(44);
        }

        // Individual clickable tab triggers (both line and segmented) reach >= 44x44px.
        for (const listId of ["tabs-line", "tabs-segmented"]) {
          const tabs = page.getByTestId(listId).getByRole("tab");
          const count = await tabs.count();
          for (let i = 0; i < count; i++) {
            const r = await hitRect(tabs.nth(i));
            expect(r.height, `${listId} tab ${i} height`).toBeGreaterThanOrEqual(44);
            expect(r.width, `${listId} tab ${i} width`).toBeGreaterThanOrEqual(44);
          }
        }

        // Compact icon buttons & switches (default and sm) reach >= 44x44px via expanded ::after hit areas.
        const iconDefault = await hitRect(page.getByTestId("btn-icon"));
        const iconSm = await hitRect(page.getByTestId("btn-icon-sm"));
        const iconXs = await hitRect(page.getByTestId("btn-icon-xs"));
        const switchDefault = await hitRect(page.getByTestId("switch-default"));
        const switchSm = await hitRect(page.getByTestId("switch-sm"));
        for (const [name, r] of [
          ["btn-icon", iconDefault],
          ["btn-icon-sm", iconSm],
          ["btn-icon-xs", iconXs],
          ["switch-default", switchDefault],
          ["switch-sm", switchSm],
        ] as const) {
          expect(r.height, `${name} hit height`).toBeGreaterThanOrEqual(44);
          expect(r.width, `${name} hit width`).toBeGreaterThanOrEqual(44);
        }

        // Expanded hit areas must not overlap neighbouring controls.
        expect(rectsOverlap(iconDefault, iconSm), "icon vs icon-sm overlap").toBe(false);
        expect(rectsOverlap(iconSm, iconXs), "icon-sm vs icon-xs overlap").toBe(false);
        expect(rectsOverlap(switchDefault, switchSm), "switch-default vs switch-sm overlap").toBe(false);
        const toggleRect = await hitRect(page.getByTestId("toggle-default"));
        expect(rectsOverlap(toggleRect, switchDefault), "toggle vs switch-default overlap").toBe(false);

        // 0px horizontal overflow across Dashboard, Trades, Notebook, Grade, Backtesting, and Settings (live defaults).
        for (const route of [
          SPECIMEN,
          "/lab/dashboard",
          "/lab/app-shell/trades/week",
          "/lab/app-shell/trade/17-nov",
          "/lab/app-shell/notebook/trade",
          "/lab/grade",
          "/lab/app-shell/backtest",
          "/lab/app-shell/backtest/apr",
          "/lab/settings/risk",
          "/lab/settings/sessions",
          "/lab/settings/instruments",
          "/lab/settings/accounts/ftmo-100k",
        ]) {
          await page.goto(route);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(overflow, `${device.label} ${route}`).toBeLessThanOrEqual(0);
        }

        // Real browser elementFromPoint hit tests on grouped header, Instruments, Account transactions, Trade nav, Notebook, and Backtest controls.
        await page.goto("/lab/dashboard", { waitUntil: "networkidle" });
        const sessionBtn = page.locator("header button[aria-label^='Session:']").first();
        const themeBtn = page.getByRole("button", { name: "Switch theme" });
        const accountBtn = page.getByRole("button", { name: "Account menu" });
        await expect(sessionBtn).toBeVisible();
        await expect(themeBtn).toBeVisible();
        await expect(accountBtn).toBeVisible();
        const sessionRect = await hitRect(sessionBtn);
        expect(sessionRect.height, "Session button hit height").toBeGreaterThanOrEqual(44);
        expect(sessionRect.width, "Session button hit width").toBeGreaterThanOrEqual(44);
        expect(rectsOverlap(await hitRect(themeBtn), await hitRect(accountBtn)), "Switch theme vs Account menu overlap").toBe(false);
        await assertElementHit(themeBtn, `${device.label} Switch theme`, true);
        await assertElementHit(accountBtn, `${device.label} Account menu`, true);

        await page.goto("/lab/settings/instruments", { waitUntil: "networkidle" });
        const moveDownBtn = page.getByRole("button", { name: "Move EURUSD down" });
        const archiveBtn = page.getByRole("button", { name: "Archive EURUSD" });
        await expect(moveDownBtn).toBeVisible();
        await expect(archiveBtn).toBeVisible();
        expect(rectsOverlap(await hitRect(moveDownBtn), await hitRect(archiveBtn)), "Move EURUSD down vs Archive EURUSD overlap").toBe(false);
        await assertElementHit(moveDownBtn, `${device.label} Move EURUSD down`, true);
        await assertElementHit(archiveBtn, `${device.label} Archive EURUSD`, true);

        await page.goto("/lab/settings/accounts/ftmo-100k", { waitUntil: "networkidle" });
        const editTxnBtn = page.locator("button[aria-label^='Edit the ']").first();
        const deleteTxnBtn = page.locator("button[aria-label^='Delete the ']").first();
        await expect(editTxnBtn).toBeVisible();
        await expect(deleteTxnBtn).toBeVisible();
        const editTxnRect = await hitRect(editTxnBtn);
        const deleteTxnRect = await hitRect(deleteTxnBtn);
        expect(editTxnRect.height, "Account Edit hit height").toBeGreaterThanOrEqual(44);
        expect(editTxnRect.width, "Account Edit hit width").toBeGreaterThanOrEqual(44);
        expect(deleteTxnRect.height, "Account Delete hit height").toBeGreaterThanOrEqual(44);
        expect(deleteTxnRect.width, "Account Delete hit width").toBeGreaterThanOrEqual(44);
        expect(rectsOverlap(editTxnRect, deleteTxnRect), "Account Edit vs Delete overlap").toBe(false);
        await deleteTxnBtn.scrollIntoViewIfNeeded();
        await assertElementHit(editTxnBtn, `${device.label} Account Edit`, true);
        await assertElementHit(deleteTxnBtn, `${device.label} Account Delete`, true);

        await page.goto("/lab/app-shell/trade/17-nov", { waitUntil: "networkidle" });
        const olderTradeBtn = page.getByRole("link", { name: "Older trade" });
        const newerTradeBtn = page.getByRole("link", { name: "Newer trade" });
        await expect(olderTradeBtn).toBeVisible();
        await expect(newerTradeBtn).toBeVisible();
        const olderRect = await hitRect(olderTradeBtn);
        const newerRect = await hitRect(newerTradeBtn);
        expect(olderRect.height, "Older trade hit height").toBeGreaterThanOrEqual(44);
        expect(olderRect.width, "Older trade hit width").toBeGreaterThanOrEqual(44);
        expect(newerRect.height, "Newer trade hit height").toBeGreaterThanOrEqual(44);
        expect(newerRect.width, "Newer trade hit width").toBeGreaterThanOrEqual(44);
        expect(rectsOverlap(olderRect, newerRect), "Older trade vs Newer trade overlap").toBe(false);
        await assertElementHit(olderTradeBtn, `${device.label} Older trade`, true);
        await assertElementHit(newerTradeBtn, `${device.label} Newer trade`, true);

        await page.goto("/lab/app-shell/notebook/trade", { waitUntil: "networkidle" });
        const boldBtn = page.locator("[role='toolbar'] button[aria-label='Bold']").first();
        const favBtn = page.getByRole("button", { name: "Favorite" });
        const moreBtn = page.getByRole("button", { name: "More actions" });
        await expect(boldBtn).toBeVisible();
        await expect(favBtn).toBeVisible();
        await expect(moreBtn).toBeVisible();
        const boldRect = await hitRect(boldBtn);
        expect(boldRect.height, "Notebook Bold hit height").toBeGreaterThanOrEqual(44);
        expect(boldRect.width, "Notebook Bold hit width").toBeGreaterThanOrEqual(44);
        expect(rectsOverlap(await hitRect(favBtn), await hitRect(moreBtn)), "Notebook Favorite vs More actions overlap").toBe(false);
        await assertElementHit(favBtn, `${device.label} Notebook Favorite`, true);
        await assertElementHit(moreBtn, `${device.label} Notebook More actions`, true);

        await page.goto("/lab/app-shell/backtest/apr", { waitUntil: "networkidle" });
        for (const [label, loc] of [
          ["Backtest +1d", page.getByRole("button", { name: "+1d: next market day" })],
          ["Backtest Next day", page.getByRole("button", { name: "Next day" })],
          ["Backtest Long", page.getByRole("radio", { name: "Long" })],
          ["Backtest Short", page.getByRole("radio", { name: "Short" })],
        ] as const) {
          await expect(loc).toBeVisible();
          const r = await hitRect(loc);
          expect(r.height, `${label} hit height`).toBeGreaterThanOrEqual(44);
          expect(r.width, `${label} hit width`).toBeGreaterThanOrEqual(44);
        }

        // Enter prices so conditional "Exit at" quick-pick buttons appear and verify >= 44x44px touch targets.
        await page.getByLabel("Entry", { exact: true }).fill("1.0850");
        await page.getByLabel("Stop", { exact: true }).fill("1.0830");
        await page.getByLabel("Target (optional)", { exact: true }).fill("1.0910");
        const exitGroup = page.getByRole("group", { name: "Exit at" });
        await expect(exitGroup).toBeVisible();
        for (const name of ["Target", "Stop", "Entry"] as const) {
          const btn = exitGroup.getByRole("button", { name });
          await expect(btn).toBeVisible();
          const r = await hitRect(btn);
          expect(r.height, `Backtest Exit at ${name} hit height`).toBeGreaterThanOrEqual(44);
          expect(r.width, `Backtest Exit at ${name} hit width`).toBeGreaterThanOrEqual(44);
        }

        // Compact chart metric selectors on Performance report use 16px text and 44px height on touch devices.
        await page.goto("/lab/app-shell/reports/performance", { waitUntil: "networkidle" });
        const metricSelects = page.locator('[data-slot="select-trigger"][data-size="sm"]');
        await expect(metricSelects).toHaveCount(2);
        for (let i = 0; i < 2; i++) {
          await expect(metricSelects.nth(i)).toHaveCSS("font-size", "16px");
          await expect(metricSelects.nth(i)).toHaveCSS("height", "44px");
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
          `${device.label} /lab/app-shell/reports/performance`,
        ).toBeLessThanOrEqual(0);

        // Account settings edit preserves 44px / 16px touch inputs & selects.
        await page.goto("/lab/settings/accounts/ftmo-100k/edit", { waitUntil: "networkidle" });
        await expect(page.locator("#acc-name")).toHaveCSS("height", "44px");
        await expect(page.locator("#acc-name")).toHaveCSS("font-size", "16px");
        await expect(page.locator("#acc-type")).toHaveCSS("height", "44px");
        await expect(page.locator("#acc-type")).toHaveCSS("font-size", "16px");

        // Screenshot Delete keeps compact absolute visual box with 44x44px hit area and no overlap/overflow.
        await page.goto("/lab/app-shell/trade/16-nov/attachments", { waitUntil: "networkidle" });
        const delShot1 = page.getByRole("button", { name: "Delete screenshot 1" });
        await expect(delShot1).toBeVisible();
        await expect(delShot1).toHaveCSS("position", "absolute");
        const delShot1Rect = await hitRect(delShot1);
        expect(delShot1Rect.height, "Delete screenshot 1 hit height").toBeGreaterThanOrEqual(44);
        expect(delShot1Rect.width, "Delete screenshot 1 hit width").toBeGreaterThanOrEqual(44);
        await assertElementHit(delShot1, `${device.label} Delete screenshot 1`, true);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
          `${device.label} /lab/app-shell/trade/16-nov/attachments`,
        ).toBeLessThanOrEqual(0);
      } finally {
        await context.close();
      }
    });
  }
}
