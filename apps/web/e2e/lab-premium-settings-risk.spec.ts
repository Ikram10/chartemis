import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** S4 · Settings → Risk preview (docs/design/premium-settings-risk-proposal.md). Fixture data only. */

const PREMIUM = "/lab/settings/risk?design=premium";

async function open(page: Page, url: string, viewport = { width: 1440, height: 900 }, theme: "midnight" | "marble" = "midnight") {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Risk" })).toBeVisible();
  if (url.includes("design=premium")) await expect(page.locator("[data-risk-preview=s4]")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

const status = (page: Page) => page.locator("[data-risk-form] [role=status]");

async function noOverflow(page: Page, label: string) {
  // A sub-pixel round-up (as on the legacy page) is not a sideways scroll. Polled: a page still streaming in can be wider for a moment.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${label}: horizontal overflow`).toBeLessThanOrEqual(1);
}

async function commit(page: Page, name: string, value: string) {
  const input = page.getByRole("spinbutton", { name, exact: true });
  await input.fill(value);
  await input.press("Enter");
}

test.describe("S4 premium Risk preview", () => {
  test("is lab-only: the unflagged route keeps the legacy sentences and save wording", async ({ page }) => {
    await open(page, "/lab/settings/risk");
    await expect(page.locator("[data-risk-preview]")).toHaveCount(0);
    await expect(page.getByText("of the balance on each trade.")).toBeVisible();
    await expect(page.getByRole("status").first()).toContainText("All changes saved");
  });

  test("one row per limit, one set of controls, 128px fields and the rail beside the form", async ({ page }) => {
    await open(page, PREMIUM);
    await expect(page.locator("[data-risk-preview=s4]")).toBeVisible();
    for (const name of ["Risk per trade", "Discretionary trades", "Orders", "Stop", "Daily stop", "Trades per day", "Open risk", "Drawdown rule"]) {
      await expect(page.getByRole("switch", { name, exact: true })).toHaveCount(1);
    }
    for (const name of ["Risk per trade, %", "Discretionary risk, %", "Daily stop, % loss", "Trades per day", "Open risk, %", "Drawdown that cuts risk, %", "Reduced risk, %", "Share of the drawdown to recover, %"]) {
      await expect(page.getByRole("spinbutton", { name, exact: true })).toHaveCount(1);
    }
    const box = await page.locator("#max-risk-input").locator("..").boundingBox();
    expect(Math.round(box!.width)).toBe(128);
    expect(Math.round((await page.locator("#max-risk-input").boundingBox())!.height)).toBe(38);
    // Counts carry no percent sign, open risk no sentence period.
    await expect(page.locator("#trades-per-day-input").locator("..")).not.toContainText("%");
    await expect(page.locator("#open-risk-input").locator("..")).toHaveText("%");

    const form = (await page.locator("[data-risk-form]").boundingBox())!;
    const rail = (await page.locator("[data-risk-rail]").boundingBox())!;
    expect(Math.round(rail.width)).toBe(320);
    expect(rail.x).toBeGreaterThan(form.x + form.width);
    await expect(status(page)).toContainText("Saved");
    await expect(status(page)).not.toContainText("All changes saved");
    await noOverflow(page, "1440");
  });

  for (const width of [375, 767, 768, 959, 960, 1024, 1280, 1920]) {
    test(`no sideways scroll and the right stacking at ${width}px`, async ({ page }) => {
      await open(page, PREMIUM, { width, height: 900 });
      await noOverflow(page, `${width}`);
      const form = (await page.locator("[data-risk-form]").boundingBox())!;
      const rail = (await page.locator("[data-risk-rail]").boundingBox())!;
      if (width < 960) expect(rail.y, "rail after the form below 960px").toBeGreaterThan(form.y + form.height - 1);
      else expect(rail.x, "rail beside the form from 960px").toBeGreaterThan(form.x + form.width);
    });
  }

  test("a phone: the switch beside the title, the field under it, 44px targets and 16px text", async ({ page }) => {
    await open(page, PREMIUM, { width: 375, height: 812 });
    const sw = (await page.getByRole("switch", { name: "Daily stop", exact: true }).boundingBox())!;
    const field = (await page.locator("#daily-stop-input").boundingBox())!;
    expect(field.y).toBeGreaterThan(sw.y + sw.height);
    expect(Math.round(field.height)).toBe(44);
    expect(await page.locator("#daily-stop-input").evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
  });

  test("a commit saves through the store, and the illustration follows it", async ({ page }) => {
    await open(page, PREMIUM + "&scenario=slow");
    const oneR = page.locator("[data-risk-rail] dd").first();
    const before = await oneR.textContent();
    await commit(page, "Risk per trade, %", "0.8");
    await expect(status(page)).toContainText("Saving…");
    await expect(oneR).not.toHaveText(before!);
    await expect(status(page)).toContainText("Saved", { timeout: 10_000 });
  });

  test("a failed save shows Save failed and Retry, which saves the same edit", async ({ page }) => {
    await open(page, PREMIUM + "&scenario=failed");
    await commit(page, "Risk per trade, %", "0.8");
    await expect(status(page)).toContainText("Save failed: The connection dropped");
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(status(page)).toContainText("Saved");
    await expect(page.getByRole("spinbutton", { name: "Risk per trade, %", exact: true })).toHaveValue("0.8");
  });

  test("a conflict offers Show the latest, never Retry", async ({ page }) => {
    await open(page, PREMIUM + "&scenario=conflict");
    await commit(page, "Open risk, %", "1.5");
    await expect(status(page)).toContainText("Your settings were changed in another tab.");
    await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
    await page.getByRole("button", { name: "Show the latest" }).click();
    await expect(status(page)).toContainText("Saved");
  });

  test("an invalid value is kept, marked and not sent", async ({ page }) => {
    await open(page, PREMIUM);
    await commit(page, "Discretionary risk, %", "5");
    await expect(status(page)).toContainText("Not saved: fix the problem marked below.");
    const input = page.getByRole("spinbutton", { name: "Discretionary risk, %", exact: true });
    await expect(input).toHaveValue("5");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    const described = (await input.getAttribute("aria-describedby"))!.split(" ");
    expect(described).toContain("discretion-risk-issues");
    await expect(page.locator("#discretion-risk-issues")).toBeVisible();
    await page.getByRole("button", { name: /Undo/ }).click();
    await expect(status(page)).toContainText("Saved");
  });

  test("a problem on another page is named, and its link keeps the scenario", async ({ page }) => {
    await open(page, PREMIUM + "&scenario=elsewhere", { width: 375, height: 812 });
    await commit(page, "Open risk, %", "1.5");
    await expect(status(page)).toContainText("Not saved: a problem on Sessions & windows.");
    await expect(page.getByRole("link", { name: "Go to Sessions & windows" })).toHaveAttribute("href", "/lab/settings/sessions?design=premium&scenario=elsewhere");
    const link = page.getByRole("link", { name: "Go to Sessions & windows" });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await status(page).locator("span").first().evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await link.click();
    await page.getByRole("button", { name: "Remove Early London" }).click();
    await expect(page.getByText("London and Early London overlap.")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Back to Risk" })).toHaveAttribute("href", PREMIUM + "&scenario=elsewhere");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Risk", exact: true }).click();
    await expect(page.getByRole("spinbutton", { name: "Open risk, %" })).toHaveValue("1.5");
    await expect(status(page)).toContainText("Saved");
  });

  test("Settings navigation preserves the overlap and Risk edit in both directions only for the recovery fixture", async ({ page }) => {
    await open(page, PREMIUM);
    const nav = page.getByRole("navigation", { name: "Settings" });
    const sessions = nav.getByRole("link", { name: "Sessions & windows", exact: true });
    await expect(sessions).toHaveAttribute("href", "/lab/settings/sessions");
    await open(page, PREMIUM + "&scenario=elsewhere");
    await commit(page, "Open risk, %", "1.5");
    await expect(sessions).toHaveAttribute("href", "/lab/settings/sessions?design=premium&scenario=elsewhere");
    await sessions.click();
    await expect(page.getByText("London and Early London overlap.").first()).toBeVisible();
    await nav.getByRole("link", { name: "Risk", exact: true }).click();
    await expect(page.getByRole("spinbutton", { name: "Open risk, %" })).toHaveValue("1.5");
    await expect(status(page)).toContainText("Not saved");
  });

  test("the In money picker changes only the illustration", async ({ page }) => {
    await open(page, PREMIUM + "&scenario=accounts");
    const picker = page.getByRole("combobox", { name: "On" });
    await picker.selectOption({ label: "Personal · GBP" });
    await expect(page.locator("[data-risk-rail]")).toContainText("£24,310.20");
    await expect(status(page)).toContainText("Saved");
    await expect(page.getByRole("button", { name: /Undo/ })).toBeDisabled();
  });

  test("privacy masks every amount in the rail", async ({ page, context }) => {
    await context.addCookies([{ name: "chartemis_review_privacy", value: "1", url: "http://127.0.0.1:3100" }]);
    await open(page, PREMIUM);
    const rail = page.locator("[data-risk-rail]");
    await expect(rail).toContainText("1R, a full-risk trade");
    await expect(rail).not.toContainText("$");
    // Editable rule values stay visible.
    await expect(page.getByRole("spinbutton", { name: "Risk per trade, %", exact: true })).toHaveValue("1");
  });

  test("turning the drawdown rule on focuses its trigger, and each value has its own problems", async ({ page }) => {
    await open(page, "/lab/settings/risk/empty?design=premium");
    await page.getByRole("switch", { name: "Drawdown rule", exact: true }).click();
    await expect(page.locator("#drawdown-trigger-input")).toBeFocused();
    for (const [input, issues] of [
      ["#drawdown-trigger-input", "drawdown-trigger-issues"],
      ["#drawdown-reduced-input", "drawdown-reduced-issues"],
      ["#drawdown-restore-input", "drawdown-restore-issues"],
    ] as const) {
      expect((await page.locator(input).getAttribute("aria-describedby"))!.split(" ")).toContain(issues);
    }
  });

  test("empty: wide like the populated page, with one template action", async ({ page }) => {
    await open(page, "/lab/settings/risk/empty?design=premium");
    await expect(page.getByRole("button", { name: "Start from London/NY FX" })).toHaveCount(1);
    const rail = (await page.locator("[data-risk-rail]").boundingBox())!;
    const form = (await page.locator("[data-risk-form]").boundingBox())!;
    expect(rail.x).toBeGreaterThan(form.x + form.width);
    await page.getByRole("button", { name: "Start from London/NY FX" }).click();
    await expect(page.getByRole("switch", { name: "Risk per trade", exact: true })).toBeChecked();
    await page.getByRole("button", { name: /Undo/ }).click();
    await expect(page.getByRole("switch", { name: "Risk per trade", exact: true })).not.toBeChecked();
  });

  test("the legacy empty route stays narrow", async ({ page }) => {
    await open(page, "/lab/settings/risk/empty");
    await expect(page.locator("[data-risk-preview]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Start from London\/NY FX/ })).toHaveCount(2);
  });

  test("changing width keeps focus and a partly typed decimal", async ({ page }) => {
    await open(page, PREMIUM, { width: 1440, height: 900 });
    const input = page.getByRole("spinbutton", { name: "Open risk, %", exact: true });
    await input.fill("1.");
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(input).toBeFocused();
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(input).toBeFocused();
    await input.pressSequentially("5");
    await input.press("Enter");
    await expect(input).toHaveValue("1.5");
  });

  for (const theme of ["midnight", "marble"] as const) {
    test(`axe: no serious violations in ${theme}`, async ({ page }) => {
      await open(page, PREMIUM, { width: 1440, height: 900 }, theme);
      const results = await new AxeBuilder({ page }).include("[data-risk-preview]").analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
});
