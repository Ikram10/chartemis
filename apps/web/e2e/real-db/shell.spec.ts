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
  const restore = world.failReads((r) => r.includes("rpc/history_trades"));
  await page.goto("/reports/performance");
  await expect(page.getByRole("heading", { level: 1, name: "Your reports didn't load" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("couldn't be read from the server");
  await expect(page.getByRole("navigation").first().getByRole("link", { name: "Dashboard" })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole("main")).toContainText("This device is offline");
  await context.setOffline(false);
  restore();
  world.takeErrors();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Your reports didn't load" })).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("Net R");
});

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
