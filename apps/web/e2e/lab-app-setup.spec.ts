import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

/** 3R-iv: Getting started and the Today card on the signed-in Dashboard (lab, fixtures). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/app-shell", "/lab/app-shell/with-account", "/lab/app-shell/today"];

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

for (const theme of THEMES)
  for (const route of ROUTES)
    test(`axe: ${route} in ${theme}`, async ({ page }) => {
      await open(page, route, theme);
      await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
      const results = await new AxeBuilder({ page: await settled(page) }).analyze();
      expect(results.violations).toEqual([]);
    });

test("day one: Getting started leads at 0 of 5 with the London/NY FX setup first, and no Today card or Soon", async ({ page }) => {
  await open(page, "/lab/app-shell");
  const card = page.locator("section[aria-labelledby=getting-started]");
  await expect(card).toContainText("0 of 5 done");
  await expect(card.getByRole("listitem")).toHaveCount(5);
  await expect(card.getByRole("link", { name: "Use the London/NY FX setup" })).toHaveAttribute("href", "/lab/models");
  // Each step opens the page that completes it.
  await expect(card.getByRole("link", { name: "Set up your time zone and sessions" })).toHaveAttribute("href", "/lab/settings/sessions");
  await expect(card.getByRole("link", { name: "Set up your instruments" })).toHaveAttribute("href", "/lab/settings/instruments");
  await expect(page.locator("section[aria-labelledby=today]")).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText("Soon");
  // The next step under the KPIs doesn't repeat the setup's action.
  await expect(page.getByRole("region", { name: "Next step" })).toContainText("No trades yet");
  await card.getByRole("button", { name: "Dismiss" }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card).toBeVisible();
});

test("first account: 1 of 5, and Today shows what the account can still lose in money only", async ({ page }) => {
  await open(page, "/lab/app-shell/with-account");
  await expect(page.locator("section[aria-labelledby=getting-started]")).toContainText("1 of 5 done");
  const today = page.locator("section[aria-labelledby=today]");
  await expect(today).toContainText("Today · Thu, 19 Nov");
  await expect(today).toContainText("FTMO 100k");
  await expect(today).toContainText("$5,000.00");
  await expect(today).not.toContainText("5.0R");
  // Risk per trade isn't set: Getting started has that step, so Today doesn't ask twice.
  await expect(today).not.toContainText("Risk per trade");
});

test("set up: Getting started is gone; Today has buffers in R and money, risk, the next session and your rules; privacy hides money", async ({ page }) => {
  await open(page, "/lab/app-shell/today");
  await expect(page.locator("section[aria-labelledby=getting-started]")).toHaveCount(0);
  const today = page.locator("section[aria-labelledby=today]");
  await expect(today).toContainText("5.0R");
  await expect(today).toContainText("$2,000.00");
  await expect(today).toContainText("1%");
  await expect(today).toContainText("discretionary 0.5%");
  await expect(today).toContainText(/opens in/);
  await expect(today).toContainText("Limit orders only");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  await expect(today).toContainText("5.0R");
  await expect(today).not.toContainText("5,000");
});

test("every limit: the tightest first, max room, the target to go, trading days and trades left; privacy keeps R (V1.1 P0-7)", async ({ page }) => {
  await open(page, "/lab/app-shell/today");
  const today = page.locator("section[aria-labelledby=today]");
  // The hero is the tightest limit: your own −2% daily stop beats the firm's 5% (reviewers).
  await expect(today).toContainText("Can still lose today, before your daily stop");
  await expect(today).toContainText("2.0R");
  await expect(today.getByRole("definition").filter({ hasText: "Comes first: the figure above" })).toHaveCount(1);
  await expect(today).toContainText("5.0R · $5,000 left");
  await expect(today).toContainText("10.0R · $10,000 left");
  await expect(today).toContainText("10.0R · $10,000 to go");
  await expect(today).toContainText("0 days · minimum 4");
  const left = page.locator("section[aria-labelledby=today-trades-left]");
  await expect(left).toContainText("3 left");
  await expect(left).toContainText("0 of 3 taken");
  // Shown once: the count and the own stop replace their rule lines.
  await expect(today).not.toContainText("At most 3 trades a day");
  await expect(today).not.toContainText("Stop for the day");
  // The challenge card below keeps the levels only, so the room isn't said twice.
  await expect(page.getByText(/^Room \$/)).toHaveCount(0);
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  await expect(today).toContainText("10.0R");
  await expect(today).not.toContainText("10,000");
});
