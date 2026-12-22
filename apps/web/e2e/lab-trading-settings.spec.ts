import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "./test";

/** 3R-ii-a-2: your trading settings in the lab (risk, sessions and windows, news, instruments). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/settings/risk",
  "/lab/settings/risk/empty",
  "/lab/settings/sessions",
  "/lab/settings/sessions/empty",
  "/lab/settings/sessions/problem",
  "/lab/settings/news",
  "/lab/settings/instruments",
  "/lab/settings/instruments/open",
] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES)
  for (const path of ROUTES)
    test(`axe: ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });

const status = (page: Page) => page.getByRole("status").filter({ hasText: /saved|Saving|Not saved/ });

test("a risk rule turned off and back on, and a value that breaks a rule shows why and isn't saved", async ({ page }) => {
  await open(page, "/lab/settings/risk");
  const toggle = page.getByRole("switch", { name: /^Trades per day/ });
  await toggle.click();
  await expect(page.getByRole("spinbutton", { name: "Trades per day" })).toBeDisabled();
  await toggle.click();
  await expect(page.getByRole("spinbutton", { name: "Trades per day" })).toHaveValue("3");
  // Turning a rule on puts the cursor in its field a frame later: wait for it, or the typing below lands there.
  await expect(page.getByRole("spinbutton", { name: "Trades per day" })).toBeFocused();

  const max = page.getByLabel("Risk per trade, %");
  await max.fill("0.2");
  await max.press("Enter");
  await expect(page.getByText("Discretionary risk can't be above your risk per trade.")).toBeVisible();
  await expect(status(page)).toContainText("Not saved");
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(max).toHaveValue("1");
  await expect(status(page)).toContainText(/All changes saved|Saving/);
});

test("a new user's risk rules are off until set, and the template fills them", async ({ page }) => {
  await open(page, "/lab/settings/risk/empty");
  await expect(page.getByText("Your risk rules are off until you set them.")).toBeVisible();
  await page.getByRole("button", { name: "Start from London/NY FX" }).last().click();
  await expect(page.getByLabel("Risk per trade, %")).toHaveValue("1");
  await expect(page.getByText("Your risk rules are off until you set them.")).toHaveCount(0);
});

test("a session edited, then Undo; an overlapping session shows its problem", async ({ page }) => {
  await open(page, "/lab/settings/sessions/empty");
  await page.getByRole("button", { name: "Add session" }).click();
  await expect(page.getByLabel("Session name: New session")).toBeVisible();
  await page.getByRole("button", { name: "Add session" }).click();
  const start = page.getByLabel("New session 2 starts");
  // The new name takes focus a frame later: typing before that would land in it.
  await expect(page.getByLabel("Session name: New session 2")).toBeFocused();
  await start.fill("09:30");
  await start.blur();
  await expect(page.getByText("New session and New session 2 overlap.")).toHaveCount(2);
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(page.getByText("New session and New session 2 overlap.")).toHaveCount(0);

  await open(page, "/lab/settings/sessions/problem");
  await expect(page.getByText("London and Early London overlap.").first()).toBeVisible();
  await expect(status(page)).toContainText("Not saved");
});

test("a news rule changed to a window, with the sample event following", async ({ page }) => {
  await open(page, "/lab/settings/news");
  await expect(page.getByText("No trading the New York session; cancel pending limits at 12:00.").first()).toBeVisible();
  await page.getByRole("combobox", { name: "CPI: rule", exact: true }).click();
  await page.getByRole("option", { name: "No entries near the release" }).click();
  await expect(page.getByLabel("CPI: minutes either side")).toHaveValue("15");
  await expect(page.getByText("No new entries 13:15–13:45; cancel pending limits at 13:15.")).toHaveCount(2);
});

test("an instrument added, renamed and archived", async ({ page }) => {
  await open(page, "/lab/settings/instruments");
  await page.getByRole("button", { name: "Add instrument" }).click();
  const symbol = page.getByLabel("Symbol: NEW");
  await symbol.fill("XAUUSD");
  await symbol.press("Enter");
  await expect(page.getByLabel("Symbol: XAUUSD")).toBeVisible();
  await page.getByRole("button", { name: "Archive XAUUSD" }).click();
  await page.getByRole("button", { name: "Show archived (1)" }).click();
  await expect(page.getByText("XAUUSD", { exact: true })).toBeVisible();
});

test("a problem on Sessions is named on Risk, with a link back to it", async ({ page }) => {
  await open(page, "/lab/settings/sessions");
  const start = page.getByLabel("London starts");
  await start.fill("04:00");
  await expect(page.getByText("Asia and London overlap.").first()).toBeVisible();
  await page.getByRole("link", { name: "Risk", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Risk" })).toBeVisible();
  await expect(status(page)).toContainText("Not saved: a problem on Sessions & windows.");
  await page.getByRole("link", { name: "Go to Sessions & windows" }).click();
  await expect(page.getByText("Asia and London overlap.").first()).toBeVisible();
});
