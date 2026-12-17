import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settled } from "./settled";

/** Premium plan D4: Check stops lists stops that look moved; nothing changes until you choose. */
test("lists the sample's moved stops and previews a correction's R before saving", async ({ page }) => {
  await page.goto("/lab/app-shell/trades/stops");
  await expect(page.getByRole("heading", { name: "2 stops look moved" })).toBeVisible();
  const first = page.getByRole("listitem").filter({ hasText: "11 Dec 2026" });
  await expect(first).toContainText("under half of the smallest risk your settings allow today (0.50%)");
  await expect(first).toContainText("+157.06R");
  await first.getByRole("button", { name: "Correct" }).click();
  const input = first.getByLabel("The stop you opened with");
  await expect(input).toBeFocused();
  const save = first.getByRole("button", { name: "Save stop" });
  await expect(save).toBeDisabled();
  await input.fill("1.4350");
  await expect(first).toContainText("The stop must be on the loss side of the entry.");
  await expect(save).toBeDisabled();
  await input.fill("1.43165");
  await expect(first).toContainText("R +157.06R → +1.09R. Net is unchanged.");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "stop corrected" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "1 stop looks moved" })).toBeVisible();
  // Ungraded: no Re-grade link.
  await expect(page.getByRole("link", { name: /Re-grade/ })).toHaveCount(0);
});

test("a graded trade's correction says the grade keeps its R and offers Re-grade; Keep confirms the file's stop", async ({ page }) => {
  await page.goto("/lab/app-shell/trades/stops");
  const graded = page.getByRole("listitem").filter({ hasText: "8 Dec 2026" });
  await graded.getByRole("button", { name: "Correct" }).click();
  await graded.getByLabel("The stop you opened with").fill("1.05512");
  await expect(graded).toContainText("keep the R as graded until you re-grade");
  await graded.getByLabel("The stop you opened with").press("Enter");
  await expect(page.getByRole("link", { name: "Stop changed since graded · Re-grade" })).toHaveAttribute("href", "/grade/8-dec-eurusd");
  const first = page.getByRole("listitem").filter({ hasText: "11 Dec 2026" });
  await first.getByRole("button", { name: "Keep the file's stop" }).click();
  await expect(page.getByRole("status").filter({ hasText: "the file's stop is confirmed" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No stops look moved" })).toBeVisible();
});

for (const theme of ["midnight", "marble"] as const) {
  test(`passes axe and fits 375px in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await page.goto("/lab/app-shell/trades/stops");
    await page.getByRole("listitem").first().getByRole("button", { name: "Correct" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page: await settled(page) }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}
