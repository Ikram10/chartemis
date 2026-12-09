import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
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
      const results = await new AxeBuilder({ page: await settled(page) }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("real trade page: only built tabs show; the net, fills and running P&L are there", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await expect(page.locator("section[aria-labelledby=trade-net]")).toContainText("+1.95R");
  // On a wide screen the fills sit under the chart, with each close's gross.
  const fills = page.locator("section[aria-labelledby=trade-fills]").filter({ visible: true });
  await expect(fills).toContainText("1.08425");
  await expect(fills).toContainText("+$2,000.00");
  await expect(page.getByRole("region", { name: "Running P&L" })).toContainText("close +1.95R");
  await expect(page.getByRole("link", { name: "Older trade" })).toHaveAttribute("href", "/lab/app-shell/trade/18-nov");
  await expect(page.getByRole("button", { name: "No newer trade" })).toBeDisabled();
  // The view-mode switch is in the header; privacy hides the money.
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(fills).not.toContainText("$2,000.00");
});

test("real trade page: MAE / MFE saves, and a Q6 break can't be saved", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await expect(page.getByRole("button", { name: "Add MAE and MFE" })).toBeVisible();
  await page.getByRole("button", { name: "Add MAE and MFE" }).click();
  const form = page.getByRole("form", { name: "MAE and MFE" });
  await form.getByLabel("MAE").fill("1.08460");
  await form.getByLabel("MFE").fill("1.08300");
  await form.getByLabel("MFE").blur();
  await expect(form).toContainText("MFE must be at or below the exit, 1.08225.");
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await form.getByLabel("MFE").fill("1.08190");
  await expect(form).toContainText("Saving ends Undo for the history.csv import.");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("section[aria-labelledby=trade-figures]")).toContainText("1.08460 / 1.08190");
});

test("real trade page, no R: money with the No stop reason; the stored MAE / MFE is flagged", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/12-oct");
  const hero = page.locator("section[aria-labelledby=trade-net]");
  await expect(hero).toContainText("$1,040.00");
  await expect(hero).toContainText("The stop equals the entry, so no R.");
  await expect(page.locator("section[aria-labelledby=trade-figures]")).toContainText("Data quality");
  await expect(page.getByRole("region", { name: "Running P&L" })).toContainText("Shown in money: no R without a usable stop.");
});

test("real trade page: below the wide breakpoint the fills are a tab", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await open(page, "/lab/app-shell/trade/19-nov");
  await page.getByRole("tab", { name: "Executions" }).click();
  await expect(page.getByRole("tabpanel", { name: "Executions" })).toContainText("1.08225");
});

test("4E-i: the trade's note sits beside Running P&L, with Stats still in view", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/16-nov/notes");
  await expect(page.getByRole("tabpanel", { name: "Notes" })).toContainText("Sample note");
  await expect(page.getByRole("tabpanel", { name: "Stats" })).toBeVisible();
  await page.getByRole("textbox", { name: "Trade note" }).click();
  await page.keyboard.type(" Typed.");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
});

test("4C-ii: a graded trade's Strategy tab reads its stored grade; an ungraded one offers Grade", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/16-nov");
  await page.getByRole("tab", { name: "Strategy" }).click();
  const grade = page.locator("section[aria-labelledby=trade-rubric]");
  await expect(grade).toContainText("4/5 stars");
  await expect(grade).toContainText("Rule break");
  await expect(grade.getByRole("link", { name: "Grade again" })).toBeVisible();
  await expect(page.locator("section[aria-labelledby=trade-hard-rules]")).toContainText("Missed");

  await open(page, "/lab/app-shell/trade/19-nov");
  await page.getByRole("tab", { name: "Strategy" }).click();
  await expect(page.locator("section[aria-labelledby=trade-rubric]")).toContainText("Not graded yet");
  await expect(page.locator("section[aria-labelledby=trade-rubric]").getByRole("link", { name: "Grade", exact: true })).toBeVisible();
});

test("remove a trade asks first, then offers Restore (audit P0-1)", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await page.getByRole("button", { name: "Remove this trade" }).click();
  await expect(page.getByRole("group", { name: "Remove this trade?" })).toBeVisible();
  // Focus moves to Cancel, the safe default; Escape steps back.
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Remove this trade" })).toBeFocused();
  await page.getByRole("button", { name: "Remove this trade" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Trade removed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore" })).toBeFocused();
  // A removed trade offers no Grade or Insights.
  await expect(page.getByRole("link", { name: "Grade this trade" })).toHaveCount(0);
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("button", { name: "Remove this trade" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Grade this trade" })).toBeVisible();
});
