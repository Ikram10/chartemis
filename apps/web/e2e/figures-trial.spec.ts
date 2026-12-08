import { expect, test } from "@playwright/test";

/** The Archivo trial (design refresh Phase 2, D5): a lab-only switch, never applied outside /lab. */
test("the lab switch sets Archivo for figures and titles, and it holds across lab pages", async ({ page }) => {
  await page.goto("/lab");
  await expect(page.locator("html")).not.toHaveAttribute("data-figures", "archivo");
  await page.getByRole("radio", { name: "Archivo" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-figures", "archivo");
  await page.goto("/lab/dashboard");
  await expect(page.locator("html")).toHaveAttribute("data-figures", "archivo");
  await page.goto("/lab");
  await page.getByRole("radio", { name: "Inter (today)" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-figures", "archivo");
});

test("outside the lab the choice is ignored", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("chartemis.figures", "archivo"));
  await page.goto("/sign-in");
  await expect(page.locator("html")).not.toHaveAttribute("data-figures", "archivo");
});
