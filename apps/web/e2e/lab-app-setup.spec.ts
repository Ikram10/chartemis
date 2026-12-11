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

test("day one: Getting started offers 3 market-neutral starter setups, hides empty KPIs, and supports Dismiss/Undo (P1-7 / C7)", async ({ page }) => {
  await open(page, "/lab/app-shell");
  const card = page.locator("section[aria-labelledby=getting-started]");
  await expect(card).toContainText("0 of 5 done");
  await expect(card.getByRole("list", { name: "Starter setups" }).getByRole("listitem")).toHaveCount(3);
  await expect(card.locator("ol > li")).toHaveCount(5);
  await expect(card.getByRole("link", { name: "Use London/NY FX" })).toHaveAttribute("href", "/lab/models");
  await expect(card.getByRole("link", { name: "Use US Indices / Futures" })).toHaveAttribute("href", "/lab/models");
  await expect(card.getByRole("link", { name: "Start blank" })).toHaveAttribute("href", "/lab/settings/sessions");
  // Empty KPI boxes stay hidden while Getting started owns the screen.
  await expect(page.getByRole("region", { name: "Key figures" })).toHaveCount(0);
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
  await expect(today).toContainText("$5,000");
  await expect(today).not.toContainText("5.0R");
  // Risk per trade isn't set: Getting started has that step, so Today doesn't ask twice.
  await expect(today).not.toContainText("Risk per trade");
});

test("set up: Getting started is gone; Today has what can be lost in R and money, risk, the next session; privacy hides money", async ({ page }) => {
  await open(page, "/lab/app-shell/today");
  await expect(page.locator("section[aria-labelledby=getting-started]")).toHaveCount(0);
  const today = page.locator("section[aria-labelledby=today]");
  await expect(today).toContainText("2.0R");
  await expect(today).toContainText("$2,000");
  await expect(today).toContainText("1%");
  await expect(today).toContainText("1R $1,000");
  await expect(today).toContainText("Discretionary trades: 0.5%.");
  await expect(today).toContainText(/opens in/);
  // Your rules stay in Settings (Ikram, 5 Dec 2026).
  await expect(today).not.toContainText("Limit orders only");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(today).toContainText("2.0R");
  await expect(today).not.toContainText("2,000");
});

test("one hero, every loss limit under All limits, trades left; the target and days stay on the challenge card; privacy keeps R (V1.1 P0-7, simplified 5 Dec)", async ({ page }) => {
  await open(page, "/lab/app-shell/today");
  const today = page.locator("section[aria-labelledby=today]");
  // The hero is the tightest limit: your own −2% daily stop beats the firm's 5% (reviewers).
  await expect(today).toContainText("Can still lose today, before your daily stop");
  await expect(today).toContainText("2.0R");
  const all = today.getByText("All limits", { exact: true });
  await expect(today.getByText("5.0R · $5,000 left")).toBeHidden();
  await all.click();
  await expect(today.getByText("5.0R · $5,000 left")).toBeVisible();
  await expect(today.getByText("10.0R · $10,000 left")).toBeVisible();
  await expect(today.getByText("2.0R · $2,000 left")).toBeVisible();
  // The target and trading days moved back to the challenge card (Ikram, 5 Dec 2026).
  await expect(today).not.toContainText("to go");
  await expect(today).not.toContainText("minimum 4");
  await expect(today).toContainText("3 of 3 left");
  await expect(today).not.toContainText("At most 3 trades a day");
  await expect(today).not.toContainText("Stop for the day");
  // The challenge card below keeps its levels and days, not the room.
  await expect(page.getByText(/^Room \$/)).toHaveCount(0);
  await expect(page.getByText("4 more to go")).toBeVisible();
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(today.getByText("10.0R · ••• left")).toBeVisible();
  await expect(today).not.toContainText("10,000");
});

test("Today card states: a hit hero with other accounts, All limits open, trades over; every limit hit (V1.1 P0-7)", async ({ page }) => {
  await open(page, "/lab/app-shell/today/states");
  const several = page.locator("section[aria-labelledby=today-several]");
  await expect(several).toContainText("Stop for today · your daily stop is hit");
  await expect(several).toContainText("Personal 50k");
  await expect(several).toContainText("Prop 25kits limit uses equity");
  await expect(several.getByText("Limit hit")).toBeVisible();
  await expect(several).toContainText("None left · 2 over");
  // 1R differs by account, so it is shown on each account's line, not beside Risk per trade.
  await expect(several.getByRole("definition").filter({ hasText: /^1%/ })).not.toContainText("1R");
  await expect(page.locator("section[aria-labelledby=today-all-hit]")).toContainText("None · loss limit hit");
  // The banner keeps the card's hero in view (audit P0-3): the tightest account, named, here hit.
  await expect(page.getByRole("region", { name: "Today", exact: true })).toContainText("Nothing left today on FTMO");
});

test("the Today banner shows what can still be lost today, as the card's hero (audit P0-3)", async ({ page }) => {
  await open(page, "/lab/app-shell/with-trades");
  const banner = page.getByRole("region", { name: "Today", exact: true });
  await expect(banner).toContainText(/Can still lose today\s*\S+\s*·\s*\S+\s*before (the daily loss limit|the max loss limit|your daily stop)/);
});

test("on an FOMC day the header names the blocked session and never offers it as the next open", async ({ page }) => {
  await open(page, "/lab/app-shell/today/news");
  const today = page.locator("section[aria-labelledby=today]");
  await expect(today).toContainText("New York blocked today (FOMC)");
  await expect(today).not.toContainText("New York opens in");
});
