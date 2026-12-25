import { expect, test } from "./test";

/** V1.1 P1-6: Ctrl+K opens the command palette; J / K step through trades; letters pause in fields. */
test("Ctrl+K finds a screen and opens it", async ({ page }) => {
  await page.goto("/lab/dashboard");
  // A streamed page briefly holds two <main>s while React swaps them in: wait for one.
  await expect(page.locator("main")).toHaveCount(1);
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search screens and actions" });
  await expect(search).toBeFocused();
  await search.fill("daily stop");
  await expect(page.getByRole("option")).toHaveText(["Risk"]);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/settings\/risk$/);
});

test("J opens the older trade", async ({ page }) => {
  await page.goto("/lab/app-shell/trade/16-nov");
  await expect(page.locator('a[data-shortcut="older"]')).toBeVisible();
  // A streamed page briefly holds two <main>s while React swaps them in: wait for one.
  await expect(page.locator("main")).toHaveCount(1);
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("j");
  await expect(page).toHaveURL(/\/trade\/13-nov$/);
});

test("only ? lists the keys: the Ctrl+K search and the page show none", async ({ page }) => {
  await page.goto("/lab/dashboard");
  // A streamed page briefly holds two <main>s while React swaps them in: wait for one.
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator("main kbd")).toHaveCount(0);
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("option", { name: "Add trade", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog").locator("kbd")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Shift+?");
  await expect(page.getByRole("option", { name: /Add trade/ })).toBeVisible();
  expect(await page.getByRole("dialog").locator("kbd").count()).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("combobox")).toHaveCount(0);
});
