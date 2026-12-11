import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/app-shell/trades/day", "/lab/app-shell/trades/week"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { level: 1, name: "Trades" })).toBeVisible();
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("real Day view: 12 day cards newest first, net over all time, the newest is open", async ({ page }) => {
  await open(page, "/lab/app-shell/trades/day");
  const cards = page.locator("article[id^=day-]");
  await expect(cards).toHaveCount(12);
  await expect(cards.first()).toContainText("Thu, 19 Nov 2026");
  await expect(cards.first()).toContainText("+1.95R");
  await expect(page.locator("section[aria-labelledby=period-net]")).toContainText("+10.57R");
  await expect(cards.first().getByRole("button", { name: /19 Nov/ })).toHaveAttribute("aria-expanded", "true");
  await expect(cards.first().getByRole("table")).toContainText("EUR/USD");
  // Decision D3 (P1-3): 1-trade days show compact execution summary pills instead of a 2-point straight sparkline.
  await expect(cards.first().locator("[aria-label='Execution summary']")).toBeVisible();
  await expect(cards.first().getByText("First entry, then the day's result at each close")).toHaveCount(0);
  // A calendar day jumps to its card.
  await page.getByRole("link", { name: /Tue, 17 Nov 2026: win/ }).click();
  await expect(page).toHaveURL(/#day-2026-11-17$/);
});

test("real Week view: each week's net as fixtures.md, Mon–Fri tiles, view tabs", async ({ page }) => {
  await open(page, "/lab/app-shell/trades/week");
  const weeks = page.locator("article");
  await expect(weeks).toHaveCount(3);
  await expect(weeks.nth(0)).toContainText("16 – 20 Nov 2026");
  await expect(weeks.nth(0)).toContainText("+3.78R");
  await expect(weeks.nth(1)).toContainText("+3.03R");
  await expect(weeks.nth(2)).toContainText("+3.76R");
  await expect(page.getByRole("link", { name: "Week", exact: true })).toHaveAttribute("aria-current", "page");
  // In $ mode the net is money; in privacy it reads R.
  await page.getByRole("radio", { name: "Account currency" }).click();
  await expect(page.locator("section[aria-labelledby=period-net]")).toContainText("$10,554.45");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(page.locator("section[aria-labelledby=period-net]")).toContainText("+10.57R");
  await expect(weeks.nth(0)).not.toContainText("$220.35");
});

test("4C-ii: week cards carry the Discipline score from stored grades; the table rates each trade", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/lab/app-shell/trades/week");
  await expect(page.getByRole("img", { name: "Discipline score, 16 – 20 Nov 2026: 93 out of 100" })).toBeVisible();
  await expect(page.getByText("of 3 graded trades")).toBeVisible();
  await page.goto("/lab/app-shell/trades/day");
  await expect(page.getByText("Not graded").first()).toBeAttached();
});
