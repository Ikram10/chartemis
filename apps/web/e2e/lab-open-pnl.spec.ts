import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

/** Audit P0-5: open P&L typed by hand for a firm limit measured from equity (lab, sample data). */
const ROUTE = "/lab/app-shell/today/open-pnl";
const THEMES = ["midnight", "marble"] as const;

async function open(page: Page, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
  await page.goto(ROUTE);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

for (const theme of THEMES)
  test(`axe: ${ROUTE} in ${theme}`, async ({ page }) => {
    await open(page, theme);
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    const results = await new AxeBuilder({ page: await settled(page) }).analyze();
    expect(results.violations).toEqual([]);
  });

test("the daily limit warning keeps the time and age of the open P&L on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page);
  const banner = page.getByRole("region", { name: "Today, daily loss limit reached" });
  await expect(banner).toContainText("Nothing left today: the daily loss limit is hit");
  await expect(banner.getByText(/open P&L as of 10:03/)).toBeVisible();
  await expect(banner.getByText("45 min old: update it on Today")).toBeVisible();
  expect(await banner.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("before: the limit asks for open P&L; the form checks it, and Esc returns focus", async ({ page }) => {
  await open(page);
  const before = page.locator("section[aria-labelledby=today]");
  await expect(before.getByText("its limit uses equity", { exact: true })).toBeVisible();
  const enter = before.getByRole("button", { name: "Enter open P&L" });
  await enter.click();
  const form = before.getByRole("form", { name: "Open P&L on Second prop 100k" });
  const pnl = form.getByLabel("Open P&L now ($)");
  await expect(pnl).toBeFocused();
  await expect(form.getByLabel("Equity at the firm's reset ($)")).toBeVisible();
  await expect(form.getByLabel("Highest equity since the account started ($)")).toBeVisible();
  await form.getByRole("button", { name: "Save open P&L" }).click();
  await expect(form.getByRole("alert")).toHaveText("Enter your open P&L (0 with nothing open).");
  await expect(pnl).toBeFocused();
  await pnl.fill("12abc");
  await form.getByRole("button", { name: "Save open P&L" }).click();
  await expect(form.getByRole("alert")).toHaveText("Enter an amount, like −250 or 1,200.");
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
  await expect(enter).toBeFocused();
});

test("after: the room comes from balance + open P&L, and a trailed high that was assumed reads up to", async ({ page }) => {
  await open(page);
  const after = page.locator("section[aria-labelledby=today]");
  await expect(after.getByText("From open P&L −$1,200 typed at 10:42")).toBeVisible();
  await expect(after.getByText("4.1R · $4,200 left")).toBeVisible();
  await expect(after.getByText("Up to 8.7R · $8,800 left")).toBeVisible();
  await expect(page.getByText("Equity $99,200.00, with the open P&L you typed (−$1,200.00).")).toBeVisible();
  // P1-2: equity-limit ChallengeCards mount Enter open P&L directly instead of stranding users on the Today card.
  await expect(page.getByText("Needs your open P&L to measure equity limits.")).toBeVisible();
  const secondCard = page.getByRole("region", { name: "Second prop 100k" });
  await expect(secondCard.getByRole("button", { name: "Enter open P&L" })).toBeVisible();
});
