import type { Page } from "@playwright/test";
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

test("Today groups your room, risk and trades left; the calendar joins once it has dates", async ({ signIn, world }) => {
  const page = await signIn("trader");
  const calendar = page.locator("section[aria-labelledby=event-calendar]");
  const unchecked = page.getByText("No release calendar yet: check today's news yourself.");
  await page.goto("/today");
  await expect(page.locator("[data-today-groups]")).toContainText("Risk per trade");
  await expect(unchecked).toBeVisible();
  await expect(calendar).toHaveCount(0);
  await world.sql("insert into economic_events (source, source_id, title, currency, at, time_basis) values ('bls', 'designs-cpi', 'Consumer Price Index', 'USD', now() + interval '20 days', 'published')");
  try {
    await page.goto("/today");
    await expect(calendar).toBeVisible();
    await expect(unchecked).toHaveCount(0);
  } finally {
    await world.sql("delete from economic_events where source_id = 'designs-cpi'");
  }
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
  // The save line agrees, and leaving asks first (Codex, #271).
  const saved = page.getByRole("status").filter({ hasText: /saved/i }).first();
  await expect(saved).toHaveText(/^Not saved: a time below can't be read\./);
  expect(await page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).toBe(true);
  const asked: string[] = [];
  page.once("dialog", (d) => { asked.push(d.message()); void d.dismiss(); });
  await page.getByRole("link", { name: "News", exact: true }).click();
  expect(asked).toEqual(["A time on this page can't be read, so it isn't saved. Leave without it?"]);
  await expect(page).toHaveURL(/\/settings\/sessions$/);
  await expect(field).toHaveValue("25:00");
  await field.press("Escape");
  await expect(saved).toHaveText(/^Saved/);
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

/** Holds the next server action on this address until released. */
async function holdSave(page: Page, path: string) {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  let started = () => {};
  const sent = new Promise<void>((done) => (started = done));
  await page.route((url) => url.pathname === path, async (route) => {
    if (route.request().method() === "POST") {
      started();
      await held;
    }
    await route.continue();
  });
  return { release, sent };
}

test("what you type while the plan is saving stays unsaved, and a reload brings it back (Codex, #271)", async ({ signIn, world }) => {
  const stored = async () => (await world.sql<{ plan: string }>("select plan from daily_entries where user_id = $1 order by day desc limit 1", [USERS.trader.id]))[0]?.plan;
  const page = await signIn("trader");
  await page.goto("/today");
  await page.waitForLoadState("networkidle");
  const plan = page.locator("textarea").first();
  const save = await holdSave(page, "/today");
  await plan.fill("probe A");
  await page.getByRole("button", { name: "Save plan" }).click();
  await save.sent;
  await plan.fill("probe B");
  save.release();
  const status = page.getByRole("status").filter({ hasText: /saved|changes/i }).first();
  await expect(status).toHaveText("Unsaved changes.");
  expect(await stored()).toContain("probe A");
  expect(await page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).toBe(true);
  page.on("dialog", (d) => void d.accept());
  await page.reload();
  await expect(plan).toHaveValue("probe B");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(status).toHaveText("Saved.");
  expect(await stored()).toContain("probe B");
});

test("the Close fields keep what you type during a save, and wait while the day closes (Codex, #271)", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto("/today/close");
  await page.waitForLoadState("networkidle");
  const line = page.getByRole("textbox", { name: /One thing for tomorrow/ });
  const status = page.getByRole("status").filter({ hasText: /saved|changes|clos/i }).first();
  const save = await holdSave(page, "/today/close");
  await line.fill("first");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await save.sent;
  await line.fill("second");
  save.release();
  await expect(status).toHaveText("Unsaved changes.");
  await expect(line).toHaveValue("second");
  await page.unrouteAll({ behavior: "wait" });
  const close = await holdSave(page, "/today/close");
  await page.getByRole("button", { name: "Close day" }).click();
  await close.sent;
  await expect(line).toBeDisabled();
  // Closed, but the page hasn't caught up yet: still nothing to type into.
  let show = () => {};
  const refreshed = new Promise<void>((done) => (show = done));
  await page.route((url) => url.pathname === "/today/close" && url.searchParams.has("_rsc"), async (route) => {
    await refreshed;
    await route.continue();
  });
  close.release();
  await expect(page.getByText("Day closed.")).toBeVisible();
  await expect(line).toBeDisabled();
  show();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
  const [row] = await world.sql<{ tomorrow: string }>("select tomorrow from daily_entries where user_id = $1 order by day desc limit 1", [USERS.trader.id]);
  expect(row!.tomorrow).toBe("second");
  await page.unrouteAll({ behavior: "wait" });
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(line).toBeEnabled();
});

test("Back and Forward ask before leaving Settings with a change that isn't saved, never between its pages (Codex, #271)", async ({ signIn }) => {
  const page = await signIn("trader");
  const asked: string[] = [];
  let answer = false;
  page.on("dialog", (d) => { asked.push(d.message()); void (answer ? d.accept() : d.dismiss()); });
  await page.goto("/today");
  await page.goto("/settings/news");
  await page.getByRole("link", { name: /^Sessions/ }).click();
  await expect(page).toHaveURL(/\/settings\/sessions$/);
  await page.getByRole("link", { name: "Back to app" }).click();
  await expect(page).not.toHaveURL(/settings/);
  const outside = new URL(page.url()).pathname;
  await page.goBack();
  await expect(page).toHaveURL(/\/settings\/sessions$/);
  const start = page.getByRole("textbox", { name: /starts$/ }).first();
  const end = page.getByRole("textbox", { name: /ends$/ }).first();
  const was = await start.inputValue();
  await start.fill(await end.inputValue());
  await start.press("Tab");
  await expect(page.getByRole("status").filter({ hasText: /^Not saved/ }).first()).toBeVisible();
  await page.evaluate(() => history.forward());
  await expect.poll(() => asked.length).toBe(1);
  await expect(page).toHaveURL(/\/settings\/sessions$/);
  await expect(start).toBeVisible();
  // To News and back: the same edits, so nothing asks.
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/\/settings\/news$/);
  await page.evaluate(() => history.forward());
  await expect(page).toHaveURL(/\/settings\/sessions$/);
  expect(asked).toHaveLength(1);
  answer = true;
  await page.evaluate(() => history.forward());
  await expect(page).toHaveURL(new RegExp(`${outside}$`));
  expect(asked).toHaveLength(2);
  void was;
});

test("Back and Forward ask while a field is still being typed in, between the Settings pages too (Codex, #271)", async ({ signIn }) => {
  const page = await signIn("trader");
  const asked: string[] = [];
  page.on("dialog", (d) => { asked.push(d.message()); void d.dismiss(); });
  await page.goto("/settings/news");
  await page.getByRole("link", { name: /^Sessions/ }).click();
  await expect(page).toHaveURL(/\/settings\/sessions$/);
  await page.getByRole("link", { name: "Back to app" }).click();
  await expect(page).not.toHaveURL(/settings/);
  await page.goBack();
  await expect(page).toHaveURL(/\/settings\/sessions$/);
  const start = page.getByRole("textbox", { name: /starts$/ }).first();
  await start.fill("25:00");
  for (const [n, go] of [[1, 1], [2, -1]] as const) {
    await page.evaluate((steps) => history.go(steps), go);
    await expect.poll(() => asked.length).toBe(n);
    await expect(page).toHaveURL(/\/settings\/sessions$/);
    await expect(start).toHaveValue("25:00");
  }
  expect(new Set(asked)).toEqual(new Set(["The field you're typing in isn't saved yet. Leave without it?"]));
  // A link is different: leaving the field for it saves a time that can be read, so nothing asks.
  await start.press("Escape");
  const was = await start.inputValue();
  const next = `${was.slice(0, 3)}${was.endsWith("05") ? "10" : "05"}`;
  await start.fill(next);
  await page.getByRole("link", { name: "News", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/news$/);
  await page.getByRole("link", { name: /^Sessions/ }).click();
  await expect(start).toHaveValue(next);
  await start.fill(was);
  await start.press("Tab");
  await expect(page.getByRole("status").filter({ hasText: /^Saved/ }).first()).toBeVisible();
  expect(asked).toHaveLength(2);
});

test("the Settings menu's text and rows are the same size as the main menu's", async ({ signIn }) => {
  const page = await signIn("trader");
  const sizes = (path: string, current: string, other: string) =>
    page.goto(path).then(async () => {
      const read = (name: string) =>
        page
          .getByRole("navigation")
          .getByRole("link", { name, exact: true })
          .first()
          .evaluate((el) => {
            const s = getComputedStyle(el);
            return { fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight, height: s.height, gap: s.columnGap, icon: getComputedStyle(el.querySelector("svg")!).width };
          });
      return { current: await read(current), other: await read(other) };
    });
  const main = await sizes("/today", "Today", "Dashboard");
  expect(main.current).toMatchObject({ fontSize: "13px", fontWeight: "500" });
  expect(await sizes("/settings/news", "News", "Instruments")).toEqual(main);
  expect((await sizes("/settings/news", "News", "Back to app")).other).toEqual(main.other);
});
