import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settled } from "./settled";

/** Premium plan D4: Check stops lists stops that look moved; nothing changes until you choose. */
test("lists the sample's moved stops and previews a correction's R before saving", async ({ page }) => {
  await page.goto("/lab/app-shell/trades/stops");
  await expect(page.getByRole("heading", { name: "2 stops look moved" })).toBeVisible();
  const first = page.getByRole("listitem").filter({ hasText: "11 Dec 2026" });
  await expect(first).toContainText("Now +157.06R. It risked 0.005% of balance. Your smallest allowed risk is 0.50%, so a stop this tight was probably moved.");
  await first.getByRole("button", { name: "Correct" }).click();
  const input = first.getByLabel("The stop you opened with");
  await expect(input).toBeFocused();
  const save = first.getByRole("button", { name: "Save stop" });
  await expect(save).toBeDisabled();
  await input.fill("1.4350");
  await expect(first).toContainText("The stop must be on the loss side of the entry.");
  await expect(save).toBeDisabled();
  await input.fill("1.43165");
  await expect(first).toContainText("R +157.06R → +1.09R · net unchanged.");
  await save.click();
  const doneRow = page.getByRole("listitem").filter({ hasText: "stop corrected" });
  await expect(doneRow).toBeFocused();
  await expect(page.getByRole("heading", { name: "1 stop looks moved" })).toBeVisible();
  // Ungraded: no Re-grade link.
  await expect(page.getByRole("link", { name: "Grade again" })).toHaveCount(0);
});

test("a graded trade's correction says the grade keeps its R and offers Re-grade; Keep confirms the file's stop", async ({ page }) => {
  await page.goto("/lab/app-shell/trades/stops");
  const graded = page.getByRole("listitem").filter({ hasText: "8 Dec 2026" });
  await graded.getByRole("button", { name: "Correct" }).click();
  await graded.getByLabel("The stop you opened with").fill("1.05512");
  await expect(graded).toContainText("keep the graded R until you grade again");
  await graded.getByLabel("The stop you opened with").press("Enter");
  // Codex P2: the saved row stays (with Grade again and focus) after the list it came from drops it.
  const regrade = page.getByRole("link", { name: "Grade again" });
  await expect(regrade).toHaveAttribute("href", "/grade/8-dec-eurusd");
  await page.waitForTimeout(400);
  await expect(regrade).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "stop corrected" })).toBeFocused();
  // Let the correction's page refresh finish before the next action (a refresh in flight can replace
  // the lab twin's in-memory list on a slow runner; the live list comes from the server each time).
  await page.waitForLoadState("networkidle");
  const first = page.getByRole("listitem").filter({ hasText: "11 Dec 2026" });
  await first.getByRole("button", { name: "Confirm stop" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "stop confirmed" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "No stops look moved" })).toBeVisible();
  // Once the server's list is empty, both saved rows still show what happened (Codex P2).
  await page.waitForTimeout(200);
  await expect(page.getByRole("listitem").filter({ hasText: "stop confirmed" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Grade again" })).toBeVisible();
});

test("Cancel and Esc return focus to Correct and clear the typed stop", async ({ page }) => {
  await page.goto("/lab/app-shell/trades/stops");
  const first = page.getByRole("listitem").filter({ hasText: "11 Dec 2026" });
  const correct = first.getByRole("button", { name: "Correct" });
  await correct.click();
  await first.getByLabel("The stop you opened with").fill("1.43");
  await page.keyboard.press("Escape");
  await expect(correct).toBeFocused();
  await correct.press("Enter");
  await expect(first.getByLabel("The stop you opened with")).toHaveValue("");
  await first.getByRole("button", { name: "Cancel" }).click();
  await expect(correct).toBeFocused();
  await expect(page.getByText("3 other imported stops are unconfirmed")).toBeVisible();
  // Codex P2: older stops beyond the checked window are named as unchecked, never as fine.
  await expect(page.getByText("2 older unconfirmed stops weren't checked: only your newest 500 trades are.")).toBeVisible();
  // Codex P2: the page says when today's risk settings are used, and what that can get wrong.
  await expect(page.getByText(/checked against your risk settings today, since past settings aren't stored/)).toBeVisible();
});

for (const theme of ["midnight", "marble"] as const) {
  test(`passes axe and fits 375px in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await page.goto("/lab/app-shell/trades/stops");
    await page.getByRole("listitem").first().getByRole("button", { name: "Correct" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page: await settled(page) }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}

test("a winner whose stop was moved to breakeven gets its R once the initial stop is typed", async ({ page }) => {
  await page.goto("/lab/app-shell/trades/stops");
  const section = page.getByRole("region", { name: "1 trade needs its initial stop" });
  await expect(section).toContainText("1 of these is a winner.");
  await expect(section).toContainText("Its stop equals the entry");
  await section.getByLabel("The stop you opened with").fill("1.0520");
  await expect(section).toContainText("The stop must be on the loss side of the entry.");
  await expect(section.getByRole("button", { name: "Save stop" })).toBeDisabled();
  // 30 pips × 2 lots × $10 = $600 risk; net $625.
  await section.getByLabel("The stop you opened with").fill("1.0468");
  await expect(section).toContainText("R none → +1.04R");
  await section.getByLabel("The stop you opened with").press("Enter");
  await expect(page.getByRole("listitem").filter({ hasText: "initial stop saved" })).toBeFocused();
});
