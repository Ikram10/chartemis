import { expect, test } from "./fixtures";
import { randomUUID } from "node:crypto";

/** Readiness plan 4.1: a page with nothing to show keeps the menu, and says what really happened. */
const nowhere = randomUUID();
const MISSING: [string, string, string][] = [
  [`/trades/${nowhere}`, "Trade not found", "All trades"],
  [`/backtest/${nowhere}`, "Session not found", "All sessions"],
  [`/notebook/note/${nowhere}`, "That note isn't here", "Back to the Notebook"],
  ["/models/nope", "Page not found", "Back to the Dashboard"],
  [`/settings/accounts/${nowhere}`, "Page not found", "Back to the Dashboard"],
  ["/reports/recaps/nope", "Page not found", "Back to the Dashboard"],
  ["/review/nope", "Page not found", "Back to the Dashboard"],
];
for (const [path, title, back] of MISSING) {
  test(`${path.replace(nowhere, "<nowhere>")} keeps the menu and one way back`, async ({ signIn }) => {
    const page = await signIn("trader");
    await page.goto(path);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: back })).toBeVisible();
    await expect(page.getByRole("navigation").first().getByRole("link", { name: "Trades", exact: true })).toBeVisible();
  });
}

test("an old weekly recap link opens that week's review (design plan step 6)", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.goto("/reports/recaps/weekly-2026-01-12");
  await expect(page).toHaveURL(/\/review\/2026-01-12$/);
  await expect(page.getByRole("heading", { level: 1, name: "Weekly review" })).toBeVisible();
});

test("an address that matches nothing has the logo and one way back", async ({ signIn }) => {
  const page = await signIn("trader");
  const response = await page.goto("/no-such-page");
  expect(response!.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the Dashboard" }).click();
  await expect(page).toHaveTitle("Dashboard");
});

test("a failed read keeps the menu, blames the right side, and Try again brings the page back", async ({ signIn, world, context }) => {
  const page = await signIn("trader");
  const restore = world.failReads((r) => r.startsWith("GET accounts"));
  await page.goto("/grade");
  await expect(page.getByRole("heading", { level: 1, name: "Your trades to grade didn't load" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("couldn't be read from the server");
  await expect(page.getByRole("navigation").first().getByRole("link", { name: "Dashboard" })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole("main")).toContainText("This device is offline");
  await context.setOffline(false);
  restore();
  world.takeErrors();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Your trades to grade didn't load" })).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("to grade");
});

for (const [path, read] of [["/", "GET accounts"], ["/today", "GET daily_entries"], ["/trades", "GET accounts"], ["/models", "GET models"], ["/notebook", "GET note_folders"], ["/progress", "GET daily_entries"], ["/settings/risk", "GET trading_settings"]] as const) {
  test(`Try again on ${path} reads it again`, async ({ signIn, world }) => {
    const page = await signIn("trader");
    const restore = world.failReads((r) => r.startsWith(read));
    await page.goto(path);
    const again = page.getByRole("button", { name: "Try again" });
    await again.press("Enter");
    // Still failing: the problem is read out again, and the button is ready for another go.
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(again).toBeVisible();
    restore();
    world.takeErrors();
    await again.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText("didn't load");
    await expect(page.locator("#content")).toBeFocused();
  });
}

test("Skip to content is the first stop, and moves past the menu", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.goto("/trades");
  await page.waitForLoadState("networkidle");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  expect(new URL(page.url()).hash).toBe("");
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.querySelector("main")!.contains(document.activeElement))).toBe(true);
});

test("on an ultrawide screen Grade puts the screenshots in the room beside the score", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.setViewportSize({ width: 2560, height: 1200 });
  await page.goto("/grade");
  const card = page.getByRole("heading", { name: "Screenshots", exact: true }).locator("xpath=ancestor::*[contains(@class,'card-surface')][1]");
  await expect.poll(async () => (await card.boundingBox())?.width ?? 0).toBeGreaterThan(600);
});

test("the old Session and Execution window tag reports open Day & time, which holds both", async ({ signIn }) => {
  const page = await signIn("trader");
  for (const id of ["session", "window"]) {
    await page.goto(`/reports/tags/${id}`);
    await expect(page).toHaveURL(/\/reports\/day-time$/);
    await expect(page.locator(`section[aria-labelledby=${id}-title] tbody tr`).first()).toBeVisible();
  }
});
