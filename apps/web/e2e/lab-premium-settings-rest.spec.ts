import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./test";

/** S8 · Settings → Sessions & windows and News previews (docs/design/premium-overhaul.md, Settings). Fixture data only. */

const SESSIONS = "/lab/settings/sessions?design=premium";
const NEWS = "/lab/settings/news?design=premium";
const THEMES = ["midnight", "marble"] as const;

async function open(page: Page, url: string, width = 1440, theme: (typeof THEMES)[number] = "midnight") {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((v) => window.localStorage.setItem("theme", v), theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  if (url.includes("design=premium")) await expect(page.locator("[data-settings-preview]")).toBeVisible();
  // A switch gets its label once the page is interactive: reading it sooner finds none on a slow machine.
  await expect(page.locator('[role=switch]:not([aria-label], [aria-labelledby])')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}
const card = (page: Page, name: string) => page.locator("[data-session-card]").filter({ has: page.getByRole("textbox", { name: `Session name: ${name}`, exact: true }) });
const status = (page: Page) => page.locator("[data-settings-form] [role=status]");

test("both are lab-only: the unflagged pages keep their layout and wording", async ({ page }) => {
  for (const url of ["/lab/settings/sessions", "/lab/settings/news"]) {
    await open(page, url);
    await expect(page.locator("[data-settings-preview]")).toHaveCount(0);
    await expect(page.getByRole("status").first()).toContainText("All changes saved");
  }
});

test("sessions: every session and window of the current page, each window inside its session's card", async ({ page }) => {
  await open(page, "/lab/settings/sessions");
  const read = () => page.getByRole("main").getByRole("textbox").evaluateAll((els) => els.map((e) => `${e.getAttribute("aria-label")}=${(e as HTMLInputElement).value}`));
  await expect(page.getByRole("textbox", { name: "Session name: London", exact: true })).toBeVisible();
  const before = await read();
  await open(page, SESSIONS);
  expect(await read()).toEqual(before);
  await expect(card(page, "London").getByRole("list", { name: "London windows" }).getByRole("listitem").first()).toBeVisible();
  await expect(card(page, "Asia")).toContainText("No entries in this session");
});

test("sessions: an edit saves on its own as now, and Undo brings it back", async ({ page }) => {
  await open(page, SESSIONS);
  const ends = card(page, "London").getByRole("textbox", { name: "London ends" });
  const was = await ends.inputValue();
  await card(page, "London").getByRole("switch", { name: "Entries allowed" }).click();
  await expect(card(page, "London").getByRole("switch", { name: "Entries allowed" })).not.toBeChecked();
  await expect(status(page)).toContainText("Saved");
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(card(page, "London").getByRole("switch", { name: "Entries allowed" })).toBeChecked();
  await expect(ends).toHaveValue(was);
});

test("sessions: removing a window moves focus on, and Add window names its session", async ({ page }) => {
  await open(page, SESSIONS);
  const windows = card(page, "London").getByRole("list", { name: "London windows" }).getByRole("listitem");
  const n = await windows.count();
  await windows.first().getByRole("button", { name: /^Remove/ }).click();
  await expect(windows).toHaveCount(n - 1);
  // The next window's Remove, so Ctrl+Z undoes the removal (in a field it would undo typing).
  await expect(windows.first().getByRole("button", { name: /^Remove/ })).toBeFocused();
  await card(page, "London").getByRole("button", { name: "Add window to London" }).click();
  await expect(windows).toHaveCount(n);
});

test("sessions: a problem shows in its own card, and nothing is saved", async ({ page }) => {
  await open(page, "/lab/settings/sessions/problem?design=premium");
  await expect(status(page)).toContainText("Not saved");
  await expect(page.locator("[data-session-card]").filter({ hasText: /overlap/ }).first()).toBeVisible();
});

test("sessions: a new user gets one template action", async ({ page }) => {
  await open(page, "/lab/settings/sessions/empty?design=premium");
  await expect(page.getByRole("button", { name: /^Start from/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Add session" })).toHaveCount(1);
});

test("news: every release of the current page with its rule, and the sample follows a change", async ({ page }) => {
  await open(page, "/lab/settings/news");
  const read = () => page.getByRole("main").getByRole("switch").evaluateAll((els) => els.map((e) => `${e.getAttribute("aria-labelledby")}=${e.getAttribute("aria-checked")}`));
  await expect(page.getByRole("switch", { name: "CPI USD" })).toBeVisible();
  const before = await read();
  await open(page, NEWS);
  expect(await read()).toEqual(before);
  const sample = page.getByRole("region", { name: /^What your rules do/ }).getByRole("listitem").filter({ hasText: "CPI m/m" });
  await expect(sample).toContainText("No trading the New York session");
  await page.getByRole("switch", { name: "CPI", exact: true }).click();
  await expect(sample).toContainText("Nothing: you have no rule for it.");
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(sample).toContainText("No trading the New York session");
});

test("the rail sits beside the form at 1440 and under it on a phone", async ({ page }) => {
  for (const url of [SESSIONS, NEWS]) {
    await open(page, url, 1440);
    const form = (await page.locator("[data-settings-form]").boundingBox())!;
    const rail = (await page.locator("[data-settings-rail]").boundingBox())!;
    expect(Math.round(rail.width)).toBe(320);
    expect(rail.x).toBeGreaterThan(form.x + form.width);
    await open(page, url, 375);
    const f = (await page.locator("[data-settings-form]").boundingBox())!;
    expect((await page.locator("[data-settings-rail]").boundingBox())!.y).toBeGreaterThan(f.y + f.height);
  }
});

for (const theme of THEMES) {
  for (const width of [375, 820, 1440, 2560]) {
    test(`no sideways scroll and axe passes in ${theme} at ${width}px`, async ({ page }) => {
      for (const url of [SESSIONS, "/lab/settings/sessions/problem?design=premium", NEWS]) {
        await open(page, url, width, theme);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), url).toBeLessThanOrEqual(1);
        const axe = new AxeBuilder({ page });
        // The top bar's streak link shows "13d" on a phone but is named "13 days": there before this preview.
        if (width < 640) axe.disableRules(["label-content-name-mismatch"]);
        expect((await axe.analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 160)}`)).toEqual([]);
      }
    });
  }
}
