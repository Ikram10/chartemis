import { expect, test } from "@playwright/test";

/**
 * V1.1 P0-9 (3R-iv, ux-review U1): the live app lists only built screens. No "Soon" label, no
 * disabled nav item, in the sidebar or the Settings menu. The lab twins render the app's own shell
 * (`variant="app"`); the lab itself still shows every screen.
 */
for (const { route, nav } of [
  { route: "/lab/app-shell/with-trades", nav: "Main" },
  { route: "/lab/app-shell/accounts", nav: "Settings" },
]) {
  test(`${route}: the ${nav} menu lists only built screens`, async ({ page }) => {
    await page.goto(route);
    const menu = page.getByRole("navigation", { name: nav });
    await expect(menu).toBeVisible();
    await expect(menu.getByText("Soon", { exact: true })).toHaveCount(0);
    await expect(menu.locator("[aria-disabled='true']")).toHaveCount(0);
    await expect(page.getByText(/coming soon/i)).toHaveCount(0);
    // Every item is a real link.
    for (const link of await menu.getByRole("link").all()) await expect(link).toHaveAttribute("href", /^\//);
  });
}

test("the collapsed app rail has no 'coming soon' tooltips either", async ({ page }) => {
  await page.goto("/lab/app-shell/with-trades");
  await page.getByRole("button", { name: "Collapse the sidebar" }).click();
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.locator("[aria-disabled='true']")).toHaveCount(0);
  await page.getByRole("button", { name: "Expand the sidebar" }).click();
});
