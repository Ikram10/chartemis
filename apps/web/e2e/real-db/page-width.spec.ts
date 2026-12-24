import type { Page } from "@playwright/test";
import { expect, test, USERS } from "./fixtures";
import { tradeId } from "./seed";

/** design-direction §2.1: every signed-in page stops growing at the same width, centred beside the menu (Ikram, 24 Dec 2026). */
const trade = tradeId(USERS.trader, 20);
const DATA = [
  "/", "/today", "/trades", "/trades/day", "/trades/week", "/trades/stops", `/trades/${trade}`, "/grade", "/notebook", "/notebook/templates", "/reports/performance", "/reports/day-time", "/reports/compare",
  "/models", "/models/slq", "/progress", "/review", "/backtest", "/backtest/compare", "/backtest/new", "/settings/risk",
];
const FORM = ["/add-trade", "/import"];

const measure = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector("main")!;
    const column = main.querySelector("[data-page-width]")!.getBoundingClientRect();
    const box = main.getBoundingClientRect();
    const past = [...main.querySelectorAll("h1, .card-surface, .header-toolbar, table")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && !el.closest(".overflow-x-auto") && (r.left < column.left - 1 || r.right > column.right + 1);
    });
    return {
      width: Math.round(column.width),
      left: Math.round(column.left - box.left),
      right: Math.round(box.right - column.right),
      past: past.map((el) => el.className.toString().slice(0, 60)),
      sideways: document.documentElement.scrollWidth > innerWidth,
    };
  });

test("every page stops at the same width on a wide screen, and the forms sooner", async ({ signIn }) => {
  test.setTimeout(150_000);
  const page = await signIn("trader");
  await page.setViewportSize({ width: 3600, height: 1200 });
  for (const [paths, width] of [[DATA, 2880], [FORM, 1600]] as const)
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("main [data-page-width]")).toHaveCount(1);
      await page.waitForLoadState("networkidle");
      const seen = await measure(page);
      expect(seen, path).toMatchObject({ width, past: [], sideways: false });
      expect(Math.abs(seen.left - seen.right), `${path} is centred`).toBeLessThanOrEqual(1);
    }
});

test("below the limit a page keeps the full width, with the usual margins", async ({ signIn }) => {
  test.setTimeout(150_000);
  const page = await signIn("trader");
  for (const [width, margin] of [[2560, 32], [1440, 24], [375, 16]] as const) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/trades", "/reports/performance", "/models", "/today", "/progress"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await measure(page), `${path} at ${width}`).toMatchObject({ left: margin, right: margin, sideways: false });
    }
  }
});
