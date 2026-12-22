import { expect, test, USERS } from "./fixtures";

/** Readiness plan 5.1 to 5.3: Today, Progress, Sessions and News show the approved design signed in, and still save. */
const PAGES = [
  ["/today", "[data-today-preview=s7]"],
  ["/progress", "[data-progress-preview=s6]"],
  ["/settings/sessions", "[data-settings-preview]"],
  ["/settings/news", "[data-settings-preview]"],
] as const;

for (const [path, marker] of PAGES) {
  test(`${path} shows the approved design, with nothing past the edge from a phone to an ultrawide screen`, async ({ signIn }) => {
    const page = await signIn("trader");
    await page.goto(path);
    await expect(page.locator(marker).first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    for (const width of [375, 1024, 1440, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
    }
  });
}

test("Today groups your room, risk and trades left, beside the dated calendar", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.goto("/today");
  await expect(page.locator("[data-today-groups]")).toContainText("Risk per trade");
  await expect(page.locator("section[aria-labelledby=event-calendar]")).toBeVisible();
});

test("a news rule turned off is stored and stays off", async ({ signIn, world }) => {
  const lead = async () => (await world.sql<{ lead: number | null }>("select (news->>'cancelPendingMinutesBefore')::int lead from trading_settings where user_id = $1", [USERS.trader.id]))[0]!.lead;
  expect(await lead()).not.toBeNull();
  const page = await signIn("trader");
  await page.goto("/settings/news");
  const rule = page.getByRole("switch", { name: /Cancel unfilled limit orders/ });
  await rule.click();
  await expect.poll(lead, { timeout: 10_000 }).toBeNull();
  await page.reload();
  await expect(rule).not.toBeChecked();
  await rule.click();
  await expect.poll(lead, { timeout: 10_000 }).not.toBeNull();
});

test("a session renamed is stored", async ({ signIn, world }) => {
  const names = async () => (await world.sql<{ names: string[] }>("select array(select x->>'label' from jsonb_array_elements(sessions) x) names from trading_settings where user_id = $1", [USERS.trader.id]))[0]!.names;
  const [first] = await names();
  const page = await signIn("trader");
  await page.goto("/settings/sessions");
  const name = page.locator(`[data-settings-form] input[value="${first}"]`).first();
  await name.fill("Morning");
  await name.blur();
  await expect.poll(names, { timeout: 10_000 }).toContain("Morning");
  await page.reload();
  await expect(page.locator('[data-settings-form] input[value="Morning"]').first()).toBeVisible();
});

test("a time that can't be read stays on screen, says so and isn't stored; 0930 is read as 09:30", async ({ signIn, world }) => {
  const start = async () => (await world.sql<{ start: number }>("select (sessions->0->>'start')::int start from trading_settings where user_id = $1", [USERS.trader.id]))[0]!.start;
  const before = await start();
  const page = await signIn("trader");
  await page.goto("/settings/sessions");
  const field = page.getByRole("textbox", { name: /starts$/ }).first();
  const shown = await field.inputValue();
  await field.fill("25:00");
  await field.press("Tab");
  await expect(field).toHaveValue("25:00");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert").filter({ hasText: "Use HH:MM" })).toBeVisible();
  expect(await start()).toBe(before);
  await field.press("Escape");
  await expect(field).toHaveValue(shown);
  await expect(page.getByRole("alert").filter({ hasText: "Use HH:MM" })).toHaveCount(0);
  await field.fill(shown.replace(":", ""));
  await field.press("Tab");
  await expect(field).toHaveValue(shown);
});

test("Undo by keyboard brings a removed session back and keeps its place, and a new session's name is ready to type over", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.goto("/settings/sessions");
  const removes = page.getByRole("button", { name: /^Remove / });
  const first = (await removes.first().getAttribute("aria-label"))!;
  await removes.first().press("Enter");
  await expect(page.getByRole("button", { name: first, exact: true })).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("button", { name: first, exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Add session" }).press("Enter");
  await expect(page.locator("input:focus")).toHaveValue(/^New session/);
  await page.keyboard.type("Zed");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Remove Zed", exact: true })).toHaveCount(1);
  const undo = page.getByRole("button", { name: /^Undo/ });
  while (!(await undo.getAttribute("aria-disabled").then((v) => v === "true"))) await undo.press("Enter");
  await expect(undo).toBeFocused();
});

test("a plan changed after saving no longer says Saved", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.goto("/today");
  const plan = page.locator("textarea").first();
  await plan.fill("Long above 1.0850");
  await page.getByRole("button", { name: "Save plan" }).click();
  const status = page.getByRole("status").filter({ hasText: /saved|changes/i }).first();
  await expect(status).toHaveText("Saved.");
  await plan.press("End");
  await plan.pressSequentially(" again");
  await expect(status).toHaveText("Unsaved changes.");
});
