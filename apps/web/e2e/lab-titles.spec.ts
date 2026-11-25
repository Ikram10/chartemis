import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;

const titleFont = (page: Page, text: string, index = 0) =>
  page
    .locator(".type-page-title", { hasText: new RegExp(`^${text}$`) })
    .nth(index)
    .evaluate((el) => getComputedStyle(el).fontFamily);

test("the trial page shows each title in Cinzel, Inter 28 and Inter 24", async ({ page }) => {
  await page.goto("/lab/titles");
  expect(await titleFont(page, "Models", 0)).toContain("Cinzel");
  expect(await titleFont(page, "Models", 1)).toContain("Inter");
  expect(await titleFont(page, "Models", 2)).toContain("Inter");
  const size = (i: number) =>
    page.locator(".type-page-title", { hasText: /^Models$/ }).nth(i).evaluate((el) => getComputedStyle(el).fontSize);
  expect(await size(1)).toBe("28px");
  expect(await size(2)).toBe("24px");
  expect(await titleFont(page, "Title font trial")).toContain("Cinzel");
});

test("the switch applies Inter titles across the lab and is remembered", async ({ page }) => {
  await page.goto("/lab/titles");
  await page.getByRole("radio", { name: "Inter 24" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-title-font", "inter-24");

  await page.goto("/lab/dashboard");
  await expect(page.locator("html")).toHaveAttribute("data-title-font", "inter-24");
  expect(await titleFont(page, "Dashboard")).toContain("Inter");

  await page.goto("/lab");
  await page.getByRole("radio", { name: "Cinzel 28" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-title-font", /.+/);
  expect(await titleFont(page, "Design lab")).toContain("Cinzel");
});

test("outside the lab, titles stay Cinzel even after choosing Inter in the lab", async ({ page }) => {
  await page.goto("/lab/titles");
  await page.getByRole("radio", { name: "Inter 24" }).click();
  await page.goto("/sign-in");
  await expect(page.locator("html")).not.toHaveAttribute("data-title-font", /.+/);
});

for (const theme of THEMES) {
  test(`axe: no accessibility violations on the trial page in ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
    await page.goto("/lab/titles");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
    expect(summary).toEqual([]);
  });
}
