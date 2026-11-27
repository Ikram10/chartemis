import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/app-shell/trade/19-nov", "/lab/app-shell/trade/12-oct"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("real trade page: only built tabs show; the net, fills and running P&L are there", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await expect(page.getByRole("tab")).toHaveText(["Stats", "Executions"]);
  await expect(page.locator("section[aria-labelledby=trade-net]")).toContainText("+1.95R");
  await page.getByRole("tab", { name: "Executions" }).click();
  await expect(page.getByRole("table")).toContainText("1.08425");
  await expect(page.getByRole("table")).toContainText("1.08225");
  await expect(page.getByRole("region", { name: "Running P&L" })).toContainText("close +1.95R");
  await expect(page.getByRole("link", { name: "Previous trade" })).toBeVisible();
  await expect(page.getByRole("button", { name: "No next trade" })).toBeDisabled();
});

test("real trade page: MAE / MFE saves, and a Q6 break can't be saved", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await page.getByRole("button", { name: "Add MAE and MFE" }).click();
  const form = page.getByRole("form", { name: "MAE and MFE" });
  await form.getByLabel("MAE").fill("1.08460");
  await form.getByLabel("MFE").fill("1.08300");
  await form.getByLabel("MFE").blur();
  await expect(form).toContainText("MFE must be at or below the exit, 1.08225.");
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await form.getByLabel("MFE").fill("1.08190");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("section[aria-labelledby=trade-figures]")).toContainText("1.08460 / 1.08190");
});

test("real trade page, no R: money with the No stop reason; the stored MAE / MFE is flagged", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/12-oct");
  const hero = page.locator("section[aria-labelledby=trade-net]");
  await expect(hero).toContainText("$1,040.00");
  await expect(hero).toContainText("The stop equals the entry, so no R.");
  await expect(page.locator("section[aria-labelledby=trade-figures]")).toContainText("Data quality");
  await expect(page.getByRole("region", { name: "Running P&L" })).toContainText("Shown in money: no R without a stop.");
});
