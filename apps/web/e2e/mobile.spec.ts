import { expect, test } from "@playwright/test";

/**
 * V1.1 P0-8, the mobile floor: at 375px the read-mostly screens never scroll sideways, and the
 * menu is a drawer. Editing models, settings and the Notebook stay desktop (v1-trader-review §3.4).
 */
const ROUTES = [
  "/lab/dashboard",
  "/lab/app-shell/with-trades",
  "/lab/app-shell/today",
  "/lab/trades/day",
  "/lab/trades/week",
  "/lab/app-shell/trades/day",
  "/lab/app-shell/trades/week",
  "/lab/trade/19-nov",
  "/lab/app-shell/trade/19-nov",
  "/lab/grade",
  "/lab/grade/19-nov/conflict",
  "/lab/grade/19-nov/saved-won",
  "/lab/progress",
  "/lab/reports/overview",
  "/lab/reports/tags/mistakes",
  "/lab/settings/instruments",
  "/lab/settings/news",
  "/lab/models/slq/rules",
  "/lab/app-shell/notebook/trade",
  "/lab/review/2026-11-09/new",
  "/lab/app-shell/day/close",
  "/lab/app-shell/day/close/no-trades",
  "/lab/app-shell/day/close/limits",
  "/lab/app-shell/backtest/mar/bookmark",
] as const;

test.use({ viewport: { width: 375, height: 812 } });

for (const route of ROUTES) {
  test(`${route} fits 375px`, async ({ page }) => {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const wide = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      const offenders: string[] = [];
      for (const element of document.querySelectorAll<HTMLElement>("body *")) {
        const box = element.getBoundingClientRect();
        if (box.width === 0 || box.right <= limit + 0.5) continue;
        // Inside a scroll region of its own (a table), sideways scroll is allowed there.
        let parent = element.parentElement;
        let contained = false;
        while (parent && parent !== document.body) {
          const style = getComputedStyle(parent);
          if (/(auto|scroll|hidden|clip)/.test(style.overflowX) && parent.getBoundingClientRect().right <= limit + 0.5) {
            contained = true;
            break;
          }
          parent = parent.parentElement;
        }
        if (!contained) offenders.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 80)} → ${Math.round(box.right)}`);
      }
      return { scroll: document.documentElement.scrollWidth, limit, offenders: offenders.slice(0, 8) };
    });
    expect(wide.offenders, `wider than ${wide.limit}px`).toEqual([]);
    expect(wide.scroll).toBeLessThanOrEqual(wide.limit);

    // Inside the page, text must stay in its own table cell or card (a calendar figure spilling into the next day).
    const spills = await page.evaluate(() => {
      const scrolls = (el: Element) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
        }
        return false;
      };
      const out: string[] = [];
      for (const box of document.querySelectorAll<HTMLElement>("td, th, .card-surface")) {
        if (scrolls(box) || box.getBoundingClientRect().width === 0) continue;
        const edge = box.getBoundingClientRect();
        for (const child of box.querySelectorAll<HTMLElement>("*")) {
          const r = child.getBoundingClientRect();
          if (r.width <= 1 || r.height <= 1 || scrolls(child) && !scrolls(box) && child.closest("[class*='overflow-x']") !== null) continue;
          if (r.right > edge.right + 1 || r.left < edge.left - 1) {
            out.push(`${box.tagName.toLowerCase()} > ${child.tagName.toLowerCase()} "${(child.textContent ?? "").trim().slice(0, 30)}"`);
            break;
          }
        }
      }
      return out.slice(0, 10);
    });
    expect(spills, "content outside its cell or card").toEqual([]);
  });
}

test("the menu is a drawer below md", async ({ page }) => {
  await page.goto("/lab/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toBeHidden();
  const open = page.getByRole("button", { name: "Open the menu" });
  await open.click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await expect(drawer).toBeVisible();
  await expect(page.locator("header").first()).toHaveAttribute("inert", "");
  await expect(drawer.getByRole("link", { name: "Add trade" })).toBeFocused();
  await expect(drawer.getByRole("link", { name: "Trades" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page.locator("header").first()).not.toHaveAttribute("inert", "");
  await expect(open).toBeFocused();

  // Tab stays inside the drawer and its button; the backdrop closes it and focus comes back.
  await open.click();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Close the menu" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Backtesting" })).toBeFocused();
  await page.mouse.click(360, 400);
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Progress Tracker" }).click();
  await expect(page).toHaveURL(/\/lab\/progress$/);
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
});

test("the page controls fold behind View on a phone", async ({ page }) => {
  await page.goto("/lab/dashboard");
  const view = page.getByRole("button", { name: /^View · Nov 2026 · R/ });
  await expect(view).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: /Filters/ })).toBeHidden();
  await view.click();
  await expect(page.getByRole("button", { name: /Filters/ })).toBeVisible();
  await page.getByRole("button", { name: /Filters/ }).focus();
  await page.keyboard.press("Escape");
  await expect(view).toHaveAttribute("aria-expanded", "false");
  await expect(view).toBeFocused();
});

test("a calendar day shows its result when tapped", async ({ page }) => {
  await page.goto("/lab/dashboard");
  await page.getByRole("button", { name: /^Thu 19 Nov: \+1\.95R · 1 trade/ }).click();
  await expect(page.getByText("Thu 19 Nov: +1.95R · 1 trade", { exact: true })).toBeVisible();
});

test("the Today card comes first on Today on a phone", async ({ page }) => {
  await page.goto("/lab/app-shell/day");
  const card = await page.locator("#today").boundingBox();
  const plan = await page.getByRole("heading", { name: "Plan" }).boundingBox();
  expect(card!.y).toBeLessThan(plan!.y);
});

test("the desktop rail is unchanged from md", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/lab/dashboard");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Collapse the sidebar|Expand the sidebar/ })).toBeVisible();
});

test("the Today strip comes before the charts on a phone", async ({ page }) => {
  await page.goto("/lab/app-shell/with-trades");
  const card = await page.getByRole("region", { name: "Today", exact: true }).boundingBox();
  const chart = await page.getByText("Cumulative", { exact: false }).first().boundingBox();
  expect(card!.y).toBeLessThan(chart!.y);
});

test("grading's bar names the tags still to pick and jumps to them (audit P2-10)", async ({ page }) => {
  await page.goto("/lab/grade");
  const chip = page.getByRole("button", { name: /^Tags 0\/\d/ });
  await expect(chip).toBeVisible();
  await chip.click();
  const focused = page.locator(":focus");
  await expect(focused).toHaveAttribute("role", /radio|checkbox/);
  await expect(focused).toBeInViewport();
});

test("live mobile View button syncs URL date range and active filter count", async ({ page }) => {
  await page.goto("/lab/app-shell/with-trades?symbol=EUR%2FUSD&side=short&range=custom&from=2026-11-02&to=2026-11-13");
  const view = page.getByRole("button", { name: /^View · / });
  await expect(view).toContainText("2 filters");
  await expect(view).not.toContainText("All time");
});

test("InfoTip has a 24×24px target, toggles on tap, and keeps its text for screen readers", async ({ page }) => {
  await page.goto("/lab/dashboard");
  const tip = page.getByRole("button", { name: "What is Net R?" });
  await expect(tip).toBeVisible();
  const box = (await tip.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(24);
  expect(box.height).toBeGreaterThanOrEqual(24);
  await tip.click();
  const popup = page.locator("[data-slot=tooltip-content]");
  await expect(popup).toBeVisible();
  // While open the trigger is described by its explanation.
  const described = await tip.getAttribute("aria-describedby");
  expect(described).toBeTruthy();
  await expect(page.locator(`[id="${described}"]`)).not.toBeEmpty();
  await expect(popup).toHaveAttribute("role", "tooltip");
  await tip.click();
  await expect(popup).toBeHidden();
});

test("mobile touch targets reach 40px on ScalePills and Grade rule controls", async ({ page }) => {
  await page.goto("/lab/app-shell/day/close");
  const pill = page.getByRole("radiogroup", { name: "Mood" }).getByRole("radio", { name: "7" });
  const pillBox = (await pill.boundingBox())!;
  expect(pillBox.height).toBeGreaterThanOrEqual(40);
  expect(pillBox.width).toBeGreaterThanOrEqual(40);

  await page.goto("/lab/grade");
  const met = page.getByRole("radio", { name: "Met" }).first();
  const metBox = (await met.boundingBox())!;
  expect(metBox.height).toBeGreaterThanOrEqual(40);
});

test("Notebook uses master-detail below lg on 375px", async ({ page }) => {
  await page.goto("/lab/app-shell/notebook/trade");
  await expect(page.getByRole("link", { name: /Back to Trade Notes/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Notebook folders" })).toBeHidden();
});

test("1024px tablet layouts have no horizontal overflow and generous Notebook/Grade columns", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  for (const route of ["/lab/settings/instruments", "/lab/settings/news", "/lab/models/slq/rules", "/lab/app-shell/notebook/trade", "/lab/grade"]) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const { scroll, limit } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, limit: document.documentElement.clientWidth }));
    expect(scroll, `${route} overflows 1024px`).toBeLessThanOrEqual(limit);
  }

  await page.goto("/lab/app-shell/notebook/trade");
  const article = (await page.locator("article").boundingBox())!;
  expect(article.width).toBeGreaterThanOrEqual(400);

  await page.goto("/lab/grade");
  const rail = (await page.getByRole("region", { name: "Score and verdict" }).filter({ visible: true }).boundingBox())!;
  expect(rail.width).toBeGreaterThanOrEqual(340);
});
