import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/empty",
  "/lab/empty/dashboard",
  "/lab/empty/trades",
  "/lab/empty/reports",
  "/lab/empty/models",
  "/lab/empty/progress",
  "/lab/empty/start-my-day",
  "/lab/empty/loading",
  "/lab/sign-in",
  "/lab/sign-in/refused",
] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

for (const path of ["/lab/empty/dashboard", "/lab/empty/trades", "/lab/empty/reports", "/lab/empty/models", "/lab/empty/progress", "/lab/empty/start-my-day"]) {
  test(`${path}: no zero shown as a result, and one next step reachable by keyboard`, async ({ page }) => {
    await open(page, path);
    const main = page.getByRole("main");
    await expect(main).not.toContainText(/\b0(\.0+)?R\b|\b0%/);
    const next = main.getByRole("link", { name: /Import trades|Open Today/ }).or(main.getByRole("button", { name: "Add the London/NY FX setup" })).first();
    await next.focus();
    await expect(next).toBeFocused();
  });
}

test("empty Progress: journal open before 07:00, trade rules show No trades", async ({ page }) => {
  await open(page, "/lab/empty/progress");
  const today = page.locator("section[aria-labelledby=empty-today]");
  await expect(today).toContainText("Open");
  await expect(today).toContainText("No trades");
  await expect(today).not.toContainText("Missed");
});

test("sign-in: the headline, one Google button, and the refusal in words", async ({ page }) => {
  await open(page, "/lab/sign-in");
  await expect(page.getByRole("heading", { name: "The anatomy of a perfect trade." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(1);
  await open(page, "/lab/sign-in/refused");
  await expect(page.getByRole("alert").filter({ hasText: "does not have access" })).toBeVisible();
});

test("sign-in carries no mythos: no constellation, Inter headline (V1.1 P1-1)", async ({ page }) => {
  await open(page, "/lab/sign-in");
  await expect(page.locator("main .card-surface svg")).toHaveCount(1); // the logo mark only (the theme toggle keeps its icons)
  expect(await page.getByRole("heading", { name: "The anatomy of a perfect trade." }).evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Inter");
});
