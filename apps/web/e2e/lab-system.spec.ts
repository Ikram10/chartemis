import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;

async function openLab(page: Page, theme: (typeof THEMES)[number]) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto("/lab/system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
}

test("the lab opens without signing in", async ({ page }) => {
  await page.goto("/lab/system");
  await expect(page).toHaveURL(/\/lab\/system$/);
  await expect(page.getByRole("heading", { level: 1, name: "Design system" })).toBeVisible();
});

for (const theme of THEMES) {
  test(`axe: no accessibility violations in ${theme}`, async ({ page }) => {
    await openLab(page, theme);
    const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
    expect(summary).toEqual([]);
  });
}

test("every interactive element can be reached by Tab and shows a focus ring", async ({ page }) => {
  await openLab(page, "midnight");

  const expected = await page.evaluate(() => {
    const selector = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => {
      if (el.matches(":disabled") || el.getAttribute("aria-disabled") === "true") return false;
      if (el.tabIndex < 0 || el.closest("[inert]")) return false;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    }).length;
  });
  expect(expected).toBeGreaterThan(40);

  const seen = new Set<string>();
  const withoutRing: string[] = [];
  for (let step = 0; step < expected + 40; step++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      el.dataset.tabSeen ??= String(performance.now()) + Math.random();
      const style = getComputedStyle(el);
      const ring =
        (style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0) ||
        (style.boxShadow !== "none" && style.boxShadow !== "") ||
        // Base UI checkbox and switch draw the ring on themselves via border colour
        el.matches("[data-slot=checkbox], [data-slot=switch], [data-slot=input], [data-slot=select-trigger]");
      const name = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 40) || el.tagName;
      return { id: el.dataset.tabSeen, ring, name: `${el.tagName.toLowerCase()} "${name}"` };
    });
    if (!info) continue;
    if (seen.has(info.id)) break;
    seen.add(info.id);
    if (!info.ring) withoutRing.push(info.name);
  }

  expect(withoutRing).toEqual([]);
  expect(seen.size).toBeGreaterThanOrEqual(expected);
});

test("view mode: R by default, arrow keys change it", async ({ page }) => {
  await openLab(page, "midnight");
  const group = page.getByRole("radiogroup", { name: "View mode" });
  await expect(group.getByRole("radio", { name: "R multiple" })).toBeChecked();

  await group.getByRole("radio", { name: "R multiple" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(group.getByRole("radio", { name: "pips" })).toBeChecked();
  await expect(group.getByRole("radio", { name: "pips" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(group.getByRole("radio", { name: "Account currency" })).toBeChecked();
});

test("tabs, select, dialog and tooltip work from the keyboard", async ({ page }) => {
  await openLab(page, "midnight");

  // Tabs
  const tabs = page.getByRole("tablist").filter({ hasText: "Executions" });
  await tabs.getByRole("tab", { name: "Stats" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "Strategy" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Model, rubric stars, automatic fails, rule checklist.")).toBeVisible();

  // Select
  await page.getByRole("combobox", { name: "Account" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "All accounts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("option", { name: "All accounts" })).toBeHidden();

  // Dialog: opens, traps focus, Escape closes and returns focus
  const trigger = page.getByRole("button", { name: "Dialog", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Undo this import?" });
  await expect(dialog).toBeVisible();
  // The dialog takes focus when it opens.
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  // Focus is trapped: however often Tab is pressed, it never lands on the page behind.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.querySelector("main")?.contains(document.activeElement))).toBe(false);
  }
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  // Tooltip on focus: a tag shows its playbook description
  await page.getByRole("button", { name: "Mistake: wrong trigger" }).focus();
  await expect(page.getByText("Trigger doesn't match the logged model").last()).toBeVisible();
});

test("filter panel: arrow keys move between categories", async ({ page }) => {
  await openLab(page, "midnight");
  await page.getByRole("tab", { name: /^General/ }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("tab", { name: /^Tags/ })).toBeFocused();
  await expect(page.getByRole("tabpanel").getByText("Mistakes")).toBeVisible();
});
