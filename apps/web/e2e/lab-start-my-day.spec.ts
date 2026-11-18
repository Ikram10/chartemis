import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/start-my-day/plan",
  "/lab/start-my-day/plan?templates=open",
  "/lab/start-my-day/plan?import=pending",
  "/lab/start-my-day/news-rules",
  "/lab/start-my-day/review",
] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  // By tag, not role: an open modal hides the page behind it from the accessibility tree.
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  // The Plan route streams its query-dependent part; let it settle before checking colours.
  await page.waitForLoadState("networkidle");
}

/** Visible elements only: a query route can leave a hidden streamed copy in the DOM (handoff, known issues). */
const visible = (page: Page, selector: string) => page.locator(selector).filter({ visible: true });

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("Plan tab: the memo template, Planning done 07:12, and the Core PCE news window on Fri 20", async ({ page }) => {
  await open(page, "/lab/start-my-day/plan");
  await expect(visible(page, "[aria-label='Plan note']")).toContainText("PRE-MARKET BIAS MEMO — [Day, Date]");
  await expect(visible(page, "[aria-label='Ritual stages']")).toContainText("Planning07:12");
  const calendar = visible(page, "section[aria-labelledby=event-calendar]");
  await expect(calendar).toContainText("Core PCE Price Index MoM");
  await expect(calendar).toContainText("No new entries 13:15–13:45");
  await expect(calendar).toContainText("Cancel pending limits at 13:15");
  await expect(calendar).toContainText("No restriction");
});

test("Plan tab: the template picker opens with the memo as the default", async ({ page }) => {
  await open(page, "/lab/start-my-day/plan");
  await visible(page, "button:has-text('Choose template')").click();
  const dialog = page.getByRole("dialog", { name: "Choose template" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Pre-Market Bias Memo/ })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("button", { name: "Default", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: /Trade review/ }).click();
  await expect(dialog.getByRole("button", { name: "Set as default" })).toBeEnabled();
});

test("Review tab: today's +1.95R, in $, then masked in privacy; session 3h 36m", async ({ page }) => {
  await open(page, "/lab/start-my-day/review");
  const hero = page.locator("section[aria-labelledby=today-net]");
  await expect(hero).toContainText("+1.95R");
  await expect(page.getByRole("main")).toContainText("3h 36m");
  const group = page.getByRole("radiogroup", { name: "View mode" });
  await group.getByRole("radio", { name: "Account currency" }).click();
  await expect(hero).toContainText("+$1,950.00");
  await group.getByRole("radio", { name: /Privacy/ }).click();
  await expect(hero).toContainText("•••");
  await expect(page.getByRole("main")).not.toContainText("1,950.00");
  await expect(page.getByRole("main")).not.toContainText("1.95R");
});

test("Review tab: mood takes 1–10 and flags 11", async ({ page }) => {
  await open(page, "/lab/start-my-day/review");
  const mood = page.getByLabel("Mood");
  await mood.fill("7");
  await expect(mood).not.toHaveAttribute("aria-invalid");
  await mood.fill("11");
  await expect(mood).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter a whole number from 1 to 10.")).toBeVisible();
});

test("the two tabs are links that work with the keyboard", async ({ page }) => {
  await open(page, "/lab/start-my-day/plan");
  const review = page.getByRole("link", { name: "Review your day" });
  await review.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/start-my-day\/review$/);
  await expect(page.getByRole("link", { name: "Review your day" })).toHaveAttribute("aria-current", "page");
});

test("Plan tab: the Import banner shows only while the last trading day is not imported", async ({ page }) => {
  await open(page, "/lab/start-my-day/plan");
  await expect(page.getByText(/not imported yet/)).toHaveCount(0);
  await open(page, "/lab/start-my-day/plan?import=pending");
  await expect(page.getByText("Trades from Wed 18 Nov are not imported yet.").filter({ visible: true })).toBeVisible();
});

test("Review tab: Finish my day is the header's primary action; the moon shows 1 of 5 stages", async ({ page }) => {
  await open(page, "/lab/start-my-day/review");
  await expect(page.getByRole("button", { name: "Finish my day" })).toBeVisible();
  await expect(page.getByText("1 of 5 stages")).toBeVisible();
});

test("Review tab: the emotion picker offers Ikram's twelve emotions", async ({ page }) => {
  await open(page, "/lab/start-my-day/review");
  const picker = page.getByRole("combobox", { name: "Emotion for the 08:42 trade" });
  await expect(picker).toContainText("Choose emotion");
  await picker.click();
  await expect(page.getByRole("option")).toHaveCount(12);
  await page.getByRole("option", { name: "Patient", exact: true }).click();
  await expect(picker).toContainText("Patient");
});

test("news-rules sample: every rule state shows with the right wording", async ({ page }) => {
  await open(page, "/lab/start-my-day/news-rules");
  const calendar = page.locator("section[aria-labelledby=event-calendar]");
  await expect(calendar).toContainText("CPI before London opens: not covered by the news rules");
  await expect(calendar).toContainText("No trading the London session (CPI)");
  await expect(calendar).toContainText("No new entries 13:15–13:45");
  await expect(calendar).toContainText("Not a rule: FOMC minutes or Fed speech");
  await expect(calendar).toContainText("No trading the New York session (FOMC)");
  await expect(calendar).toContainText("Not a rule: ECB or BoC rate decision");
  await expect(calendar).toContainText("Not a rule: Euro-area or Canadian jobs");
  await expect(calendar).toContainText("Open positions: close before high impact");
  await expect(calendar).toContainText("No restriction");
});

test("Review tab: the highlighted emotion is visible from the keyboard", async ({ page }) => {
  await open(page, "/lab/start-my-day/review");
  const picker = page.getByRole("combobox", { name: "Emotion for the 08:42 trade" });
  await picker.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  const highlighted = page.locator("[data-slot=select-item][data-highlighted]");
  await expect(highlighted).toHaveCount(1);
  const shadow = await highlighted.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).not.toBe("none");
});
