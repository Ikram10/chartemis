import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** S6 · Progress preview (docs/design/premium-overhaul.md, item 6). Fixture data only. */

const PREMIUM = "/lab/progress?design=premium";
const STATES = "/lab/progress/states?design=premium";
const THEMES = ["midnight", "marble"] as const;

async function open(page: Page, url: string, width = 1440, theme: (typeof THEMES)[number] = "midnight") {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((v) => window.localStorage.setItem("theme", v), theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  if (url.includes("design=premium")) await expect(page.locator("[data-progress-preview=s6]")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
const panel = (page: Page, id: string) => page.locator(`section[aria-labelledby=${id}]`);
const box = async (page: Page, id: string) => (await panel(page, id).boundingBox())!;

test("is lab-only: the unflagged page keeps the current layout", async ({ page }) => {
  await open(page, "/lab/progress");
  await expect(page.locator("[data-progress-preview]")).toHaveCount(0);
  await expect(page.getByRole("table", { name: "Current rules with follow rate" })).toBeVisible();
});

test("from 1,080px of content: 20 / 30 / 50, equal heights of at least 320px", async ({ page }) => {
  await open(page, PREMIUM, 1440);
  const [a, b, c] = [await box(page, "progress-streak"), await box(page, "progress-checklist"), await box(page, "progress-heatmap")];
  expect(Math.abs(a.y - c.y)).toBeLessThan(1);
  for (const p of [b, c]) expect(Math.abs(p.height - a.height)).toBeLessThan(1);
  expect(a.height).toBeGreaterThanOrEqual(320);
  const total = a.width + b.width + c.width;
  expect(a.width / total).toBeCloseTo(0.2, 1);
  expect(b.width / total).toBeCloseTo(0.3, 1);
  expect(c.width / total).toBeCloseTo(0.5, 1);
});

test("below that the history takes the full width under the other two; a phone stacks everything", async ({ page }) => {
  await open(page, PREMIUM, 1100);
  const [a, b, c] = [await box(page, "progress-streak"), await box(page, "progress-checklist"), await box(page, "progress-heatmap")];
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  expect(c.y).toBeGreaterThan(a.y + a.height);
  expect(c.width).toBeGreaterThan(a.width + b.width);
  await open(page, PREMIUM, 375);
  const [d, e, f] = [await box(page, "progress-streak"), await box(page, "progress-checklist"), await box(page, "progress-heatmap")];
  expect(e.y).toBeGreaterThan(d.y + d.height);
  expect(f.y).toBeGreaterThan(e.y + e.height);
});

test("keeps the current page's figures: streak 13, best 13, the 10-day mark, 4/4 today with 2 open", async ({ page }) => {
  await open(page, "/lab/progress");
  const period = await panel(page, "progress-period").innerText();
  const [score] = period.match(/\d+%/)!;
  const [met] = period.match(/\d+ of \d+/)!;
  await open(page, PREMIUM);
  const summary = panel(page, "progress-streak");
  await expect(summary).toContainText("13");
  await expect(summary).toContainText("Best 13 days");
  await expect(summary).toContainText("10-day mark");
  await expect(summary).toContainText(score!);
  await expect(summary).toContainText(`${met} decided checks met`);
  const list = panel(page, "progress-checklist");
  await expect(list).toContainText("4/4");
  await expect(list).toContainText("2 open");
  await expect(list.getByRole("listitem").filter({ hasText: "Journal by 07:00" })).toContainText("Late · counted");
});

test("each day is a mark with its meaning in words, and today is open", async ({ page }) => {
  await open(page, STATES);
  const map = page.getByRole("list", { name: "Activity per day" });
  for (const [day, state, words] of [["4 Nov", "completed", "All met"], ["5 Nov", "partial", "Partly met"], ["11 Nov", "missed", "Missed"], ["19 Nov", "open", "Still open"]] as const) {
    const cell = map.getByRole("button", { name: new RegExp(`^${day}: .* · ${words}$`) });
    await expect(cell).toHaveAttribute("data-day-state", state);
  }
  await expect(map.getByRole("button", { name: /^16 Nov: / })).toHaveAttribute("data-day-state", "none");
  await expect(page.getByRole("list", { name: "What each mark means" }).getByRole("listitem")).toHaveText(["All met", "Partly met", "Missed", "Still open", "Nothing to score"]);
  // One Tab stop, arrows move, as on the current page.
  await expect(map.locator('button[tabindex="0"]')).toHaveCount(1);
  await map.locator('button[tabindex="0"]').focus();
  await page.keyboard.press("ArrowUp");
  await expect(map.locator("button:focus")).toHaveAttribute("aria-label", /^18 Nov/);
});

test("rules: condition, streak, compliance with its count and the last decided days", async ({ page }) => {
  await open(page, STATES);
  const table = page.getByRole("table", { name: /^Your rules/ });
  await expect(table.getByRole("columnheader")).toHaveText(["Rule", "Condition", "Streak", "Compliance", "Trend"]);
  await expect(table.getByRole("row")).toHaveCount(7);
  await expect(table.getByRole("row", { name: /Day closed/ })).toContainText(/\d+% \d+ of \d+ days/);
  await expect(table.getByRole("row", { name: /Day closed/ })).toContainText(/\d+ of last 10/);
  await open(page, STATES, 375);
  await expect(page.getByRole("list", { name: "Your rules" }).getByRole("heading")).toHaveCount(6);
  await expect(table).toBeHidden();
});

for (const theme of THEMES) {
  for (const width of [375, 820, 1440, 2560]) {
    test(`no sideways scroll and axe passes in ${theme} at ${width}px`, async ({ page }) => {
      for (const url of [PREMIUM, STATES]) {
        await open(page, url, width, theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 160)}`)).toEqual([]);
      }
    });
  }
}
