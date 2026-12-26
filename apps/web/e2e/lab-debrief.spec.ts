import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { REVIEW_PRIVACY } from "../src/lib/review/links";
import { settled } from "./settled";
import { expect, test } from "./test";

const GRADE = "/lab/grade/19-nov/debrief";
const SETTINGS = "/lab/settings/debrief";
const card = (page: Page) => page.getByRole("region", { name: "Debrief", exact: true }).filter({ visible: true });
const OLLAMA = "http://127.0.0.1:11434";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

/** Ollama on this PC, answering in the browser's place. */
async function ollama(page: Page, answer: object) {
  const asked: string[] = [];
  await page.route(`${OLLAMA}/**`, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (route.request().url().endsWith("/api/tags")) return route.fulfill({ headers: CORS, json: { models: [{ name: "gemma4:12b" }] } });
    asked.push(route.request().postData() ?? "");
    return route.fulfill({ headers: CORS, json: { message: { content: JSON.stringify(answer) } } });
  });
  return asked;
}

test("nothing is applied until it is picked, and Undo takes a pick back", async ({ page }) => {
  await page.goto(GRADE);
  const debrief = card(page);
  await debrief.getByRole("button", { name: "Suggest" }).click();
  await expect(debrief.getByRole("status").first()).toContainText("7 suggestions and a note · Sample answer");
  const rule = page.getByRole("radiogroup", { name: "Limit order." });
  await expect(rule.getByRole("radio", { name: "Missed", exact: true })).not.toBeChecked();
  await expect(debrief.getByRole("button", { pressed: true })).toHaveCount(0);

  await debrief.getByRole("button", { name: "Mark missed: Limit order." }).click();
  await expect(rule.getByRole("radio", { name: "Missed", exact: true })).toBeChecked();
  await expect(debrief.getByRole("button", { name: "Marked missed: Limit order." })).toBeFocused();
  // Enter again on the picked suggestion does nothing: it never saves the trade.
  await page.keyboard.press("Enter");
  await expect(debrief.getByRole("button", { name: "Marked missed: Limit order." })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(rule.getByRole("radio", { name: "Missed", exact: true })).not.toBeChecked();

  await debrief.getByRole("button", { name: "Market chased" }).click();
  await expect(debrief.getByRole("button", { name: "Market chased" })).toHaveAttribute("aria-pressed", "true");
  // A pick-one tag keeps the focus among the suggestions.
  await debrief.getByRole("button", { name: "London sweep Asia" }).click();
  await expect(debrief.getByRole("button", { name: "London sweep Asia" })).toBeFocused();
  await debrief.getByRole("button", { name: "Impatient" }).click();
  await expect(debrief.getByRole("button", { name: "Impatient" })).toHaveAttribute("aria-pressed", "true");
  await debrief.getByRole("button", { name: "Add to note" }).click();
  await expect(debrief.getByRole("button", { name: "Added to note" })).toBeVisible();
  await debrief.getByRole("textbox").fill("something new");
  await expect(debrief.getByText("Your lines changed since these suggestions. Suggest again.")).toBeVisible();
  await debrief.getByRole("button", { name: "Hide suggestions" }).click();
  await expect(debrief.getByText("Missed rules")).toHaveCount(0);
});

test("Enter in the lines is a new line, never a save", async ({ page }) => {
  await page.goto(GRADE);
  const lines = card(page).getByRole("textbox");
  await lines.fill("one");
  await lines.press("Enter");
  await lines.pressSequentially("two a j");
  await expect(lines).toHaveValue("one\ntwo a j");
  await expect(page).toHaveURL(new RegExp(`${GRADE}$`));
});

test("privacy hides your words and the note", async ({ page }) => {
  await page.addInitScript((name) => (document.cookie = `${name}=1; Path=/`), REVIEW_PRIVACY);
  await page.goto(GRADE);
  await card(page).getByRole("button", { name: "Suggest" }).click();
  await expect(card(page).getByText(/You wrote:/)).toHaveCount(0);
  await expect(card(page).getByText("Hidden in privacy view.", { exact: true })).toBeVisible();
  await expect(card(page).getByRole("button", { name: "Add to note" })).toHaveAttribute("aria-disabled", "true");
});

test("turned on in Settings, Grade asks the model on this PC and never sends the result", async ({ page }) => {
  const asked = await ollama(page, { note: "I bought at 1.0850.", missed_rules: [{ rule: "R1", words: "not in the lines" }], tags: ["Mistakes: revenge"], emotion: "none" });
  await page.goto(SETTINGS);
  await page.getByRole("switch", { name: "Debrief on Grade" }).click();
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "It works. gemma4:12b read a sample trade" })).toBeVisible();
  await page.goto(GRADE);
  await card(page).getByRole("textbox").fill("bought late");
  await card(page).getByRole("button", { name: "Suggest" }).click();
  await expect(card(page).getByText("0 suggestions and a note · gemma4:12b")).toBeVisible();
  await expect(card(page).getByText("None found in your lines.")).toBeVisible();
  await expect(card(page).getByText("Check 1.0850: not in your lines.")).toBeVisible();
  const body = JSON.parse(asked.at(-1)!) as { messages: { content: string }[] };
  expect(body.messages[1]!.content).toBe("bought late");
  expect(body.messages[0]!.content).not.toMatch(/\bwinner|\bnet\b|\$/i);
});

test("Test says what is missing", async ({ page }) => {
  await page.route(`${OLLAMA}/**`, (route) => route.abort());
  await page.goto(SETTINGS);
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await expect(page.getByText(/Nothing answered\. Open Ollama/)).toBeVisible();
  await page.getByLabel("Ollama address").fill("http://192.168.1.4:11434");
  await expect(page.getByText("Use an address on this PC, such as http://127.0.0.1:11434.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Test", exact: true })).toBeDisabled();
});

for (const theme of ["midnight", "marble"] as const)
  for (const route of [GRADE, SETTINGS])
    test(`axe and 375px: ${route} in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.goto(route);
      if (route === GRADE) await card(page).getByRole("button", { name: "Suggest" }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
