import { expect, test, type Page } from "@playwright/test";

/**
 * S3 Live: the Notebook's save coordinator in the premium lab twin (fixture saves, nothing stored).
 * The unit tests (`save-coordinator.test.ts`) cover every ordering case with controlled promises; these
 * check the same promises hold across real route changes in the browser.
 */

const NOTE = "/lab/app-shell/notebook/note?design=premium";

async function open(page: Page, url: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await expect(page.getByRole("textbox", { name: "Note", exact: true })).toBeVisible();
}

async function typeInNote(page: Page, text: string) {
  const editor = page.getByRole("textbox", { name: "Note", exact: true });
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(text);
}

test.describe("Notebook saves across navigation (S3 Live, proposal §10.3)", () => {
  test("A and B: an edit left within the delay, then a slow save in flight, is saved and shown on return", async ({ page }) => {
    await open(page, `${NOTE}&save=slow`);
    await typeInNote(page, " kept across routes");
    // Leave before the 800 ms delay ends; the save starts at once and finishes after the page changed.
    await page.getByRole("link", { name: "Templates" }).click();
    await expect(page).toHaveURL(/notebook\/templates/);
    await page.waitForTimeout(1500);
    await expect(page.getByRole("alert").filter({ hasText: "didn't save" })).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole("textbox", { name: "Note", exact: true })).toContainText("kept across routes");
    // The fixture store has it too: the list's preview of the note reads the saved text.
    await expect(page.getByRole("link", { name: /Sample: ideas to test.*kept across routes/ })).toBeVisible();
  });

  test("C: a save that fails after leaving keeps the text, says so, and opens the note again", async ({ page }) => {
    await open(page, `${NOTE}&save=error`);
    await typeInNote(page, " never dropped");
    await page.getByRole("link", { name: "Templates" }).click();
    await expect(page).toHaveURL(/notebook\/templates/);
    const notice = page.getByRole("alert").filter({ hasText: "A note didn't save" });
    await expect(notice).toBeVisible({ timeout: 5000 });
    await expect(notice).not.toContainText("never dropped"); // the notice names the note, never its text
    await notice.getByRole("link", { name: /^Open / }).click();
    const editor = page.getByRole("textbox", { name: "Note", exact: true });
    await expect(editor).toContainText("never dropped");
    await expect(page.getByRole("status").filter({ hasText: "didn't save" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(notice).toHaveCount(0); // the note is open again: its editor shows the state
  });

  test("D: a conflict keeps the text, offers a copy and both versions, and saves nothing more", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, `${NOTE}&save=conflict`);
    await typeInNote(page, " mine");
    const choose = page.getByRole("region", { name: "Choose a version" });
    await expect(choose).toBeVisible({ timeout: 3000 });
    await expect(choose.getByRole("button", { name: "Keep mine" })).toHaveCount(0);
    await choose.getByRole("button", { name: "Copy my text" }).click();
    await expect(choose.getByRole("status")).toHaveText(/Copied/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("mine");
    await typeInNote(page, " more");
    await page.waitForTimeout(1200);
    await expect(page.getByRole("textbox", { name: "Note", exact: true })).toContainText("mine more");
    await expect(choose).toBeVisible();
    await choose.getByRole("button", { name: "Use the saved version" }).click();
    await expect(choose).toBeHidden();
    await expect(page.getByRole("textbox", { name: "Note", exact: true })).not.toContainText("mine more");
  });

  test("leaving the page with an unsaved edit asks first", async ({ page }) => {
    await open(page, `${NOTE}&save=slow`);
    await typeInNote(page, " x");
    const asked = new Promise<string>((resolve) => page.once("dialog", (d) => (resolve(d.type()), void d.dismiss())));
    await page.evaluate(() => {
      window.location.href = "about:blank";
    });
    expect(await asked).toBe("beforeunload");
  });
});
