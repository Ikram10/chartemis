import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** S7 · Today → Prepare preview (docs/design/premium-overhaul.md §1.3 and "7. Today"). Fixture data only. */

const DAY = "/lab/app-shell/day?design=premium";
const FRIDAY = "/lab/app-shell/day/friday?design=premium";
const THEMES = ["midnight", "marble"] as const;

async function open(page: Page, url: string, width = 1440, theme: (typeof THEMES)[number] = "midnight") {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((v) => window.localStorage.setItem("theme", v), theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  if (url.includes("design=premium")) await expect(page.locator("[data-today-preview=s7]")).toBeVisible();
  // A streamed page briefly holds two copies, the first in the old layout.
  for (const id of ["today-plan", "today"]) await expect(card(page, id)).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
}
const card = (page: Page, id: string) => page.locator(`section[aria-labelledby=${id}]`);
const calendar = (page: Page) => card(page, "event-calendar");
const plan = (page: Page) => page.getByRole("group", { name: "Today's plan" });

test("is lab-only: the unflagged page keeps the current layout", async ({ page }) => {
  await open(page, "/lab/app-shell/day");
  await expect(page.locator("[data-today-preview]")).toHaveCount(0);
  await expect(page.locator("[data-calendar-day]")).toHaveCount(0);
  await expect(page.locator("[data-today-groups]")).toHaveCount(0);
  await expect(calendar(page)).toContainText("FOMC");
});

test("calendar: today leads with its date, times in a column, and the same rules", async ({ page }) => {
  await open(page, DAY);
  const days = calendar(page).locator("[data-calendar-day]");
  await expect(days).toHaveCount(2);
  await expect(days.first()).toHaveAccessibleName("Today, Wed 9 Dec");
  await expect(days.first().getByRole("listitem").filter({ hasText: "FOMC" })).toContainText("No trading the New York session");
  await expect(days.first().getByRole("listitem").filter({ hasText: "BoC rate decision" })).toContainText("Warning only, not a rule");
  await expect(days.last()).toContainText("CPI");
  await expect(calendar(page)).toContainText("Euro-area CPI and jobs: no schedule source yet.");
  await expect(calendar(page).getByText("Earlier this week")).toHaveCount(0);
});

test("a Friday: today has nothing, and the days before it are folded but reachable", async ({ page }) => {
  await open(page, FRIDAY);
  await expect(page.getByRole("region", { name: "Today, Fri 11 Dec" })).toContainText("No releases your news rules cover.");
  await expect(page.getByRole("region", { name: "Wed 9 Dec" })).toBeHidden();
  await calendar(page).getByText("Earlier this week · 3 releases").click();
  await expect(page.getByRole("region", { name: "Wed 9 Dec" })).toBeVisible();
});

test("plan: every field of the template is there, aligned, and saves the same text", async ({ page }) => {
  await open(page, "/lab/app-shell/day");
  const names = await plan(page).getByRole("textbox").evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).placeholder));
  await plan(page).getByPlaceholder("what kills the bias").fill("Close above 1.0900");
  await page.getByRole("button", { name: "Edit as text" }).click();
  const before = await page.getByRole("textbox", { name: "Today's plan" }).inputValue();
  await page.evaluate(() => localStorage.clear());
  await open(page, DAY);
  expect(await plan(page).getByRole("textbox").evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).placeholder))).toEqual(names);
  const left = async (hint: string) => (await plan(page).getByPlaceholder(hint, { exact: true }).boundingBox())!.x;
  expect(await left("LVN / VAH / VAL levels")).toBe(await left("what kills the bias"));
  await plan(page).getByPlaceholder("what kills the bias").fill("Close above 1.0900");
  await page.getByRole("button", { name: "Edit as text" }).click();
  expect(await page.getByRole("textbox", { name: "Today's plan" }).inputValue()).toBe(before);
});

test("Today card: room, then risk and trades left, then the rule to watch, divided", async ({ page }) => {
  await open(page, DAY);
  const groups = page.locator("[data-today-groups]");
  await expect(groups).toContainText("Risk per trade");
  await expect(groups).toContainText("2 of 3 left");
  await expect(groups).toContainText("Rule to watch");
  await expect(card(page, "today")).toContainText("2.0R");
});

test("columns: plan and a side column at 1440, three at 2560, and the side column first on a phone", async ({ page }) => {
  const x = async (id: string) => (await card(page, id).boundingBox())!;
  await open(page, DAY, 1440);
  await expect.poll(async () => (await x("event-calendar")).x - (await x("today")).x).toBe(0);
  await open(page, DAY, 2560);
  // The three columns fill the page: no empty band at the right.
  await expect.poll(async () => { const c = await x("event-calendar"); return c.x + c.width; }).toBeGreaterThan(2560 - 60);
  const [p, t, c] = [await x("today-plan"), await x("today"), await x("event-calendar")];
  expect(p.x < t.x && t.x < c.x).toBe(true);
  expect(Math.abs(t.y - c.y)).toBeLessThan(1);
  await open(page, DAY, 375);
  expect((await x("today")).y).toBeLessThan((await x("today-plan")).y);
});

for (const theme of THEMES) {
  for (const width of [375, 820, 1440, 2560]) {
    test(`no sideways scroll and axe passes in ${theme} at ${width}px`, async ({ page }) => {
      for (const url of [DAY, FRIDAY]) {
        await open(page, url, width, theme);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const axe = new AxeBuilder({ page });
        // The top bar's streak link shows "13d" on a phone but is named "13 days": there before this preview.
        if (width < 640) axe.disableRules(["label-content-name-mismatch"]);
        expect((await axe.analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 160)}`)).toEqual([]);
      }
    });
  }
}
