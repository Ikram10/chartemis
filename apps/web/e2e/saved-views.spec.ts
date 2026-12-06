import { expect, test } from "@playwright/test";

/** V1.1 P1-11: a saved view is a name for the URL's filters; the lab keeps them in memory. */
test("save the filters shown as a view, open it, delete it", async ({ page }) => {
  await page.goto("/lab/app-shell/with-trades?result=loss");
  await page.getByRole("button", { name: "Views" }).click();
  const list = page.getByRole("list", { name: "Saved views" });
  await expect(list.getByRole("link")).toHaveText(["London session", "Losers only"]);
  await expect(list.getByRole("link", { name: "Losers only" })).toHaveAttribute("aria-current", "page");
  await page.getByLabel("Save what's shown now as").fill("My losers");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: 'Saved "My losers".' })).toBeVisible();
  await expect(list.getByRole("link", { name: "My losers" })).toHaveAttribute("href", /\?result=loss$/);
  await page.getByRole("button", { name: 'Delete the view "My losers"' }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(list.getByRole("link", { name: "My losers" })).toHaveCount(0);
});
