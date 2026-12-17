import { expect, test, type Page } from "@playwright/test";
import { PREMIUM_TOKENS } from "../src/lab/tokens";

const specimen = "/lab/system/tokens";
const palette = (page: Page) => page.locator("html").evaluate((html) => {
  const style = getComputedStyle(html);
  return ["surface", "hairline", "ring"].map((name) =>
    style.getPropertyValue(`--ct-${name}`).trim().toLowerCase().replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3"),
  );
});

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme} switch is persistent and confined to the lab`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(specimen);
    const html = page.locator("html");
    const toggle = page.getByRole("switch", { name: "Premium" });
    await expect(html).toHaveAttribute("data-theme", theme);
    await expect(html).not.toHaveAttribute("data-design");
    const original = await palette(page);
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(html).toHaveAttribute("data-design", "premium");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveCSS("outline-width", "2px");
    const tokens = PREMIUM_TOKENS[theme];
    const premium = [tokens.surface, tokens.hairline, theme === "marble" ? tokens.moonlight : tokens.primary]
      .map((v) => v.toLowerCase());
    expect(await palette(page)).toEqual(premium);
    expect(premium).not.toEqual(original);
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page).toHaveURL(/\/lab\/dashboard$/);
    await expect(html).toHaveAttribute("data-design", "premium");
    await expect(page.locator(".hunt-line").first()).toHaveCSS("animation-name", "none");
    await page.reload();
    await expect(html).toHaveAttribute("data-design", "premium");
    await page.goto("/sign-in?design=premium");
    await expect(html).not.toHaveAttribute("data-design");
    expect(await palette(page)).toEqual(original);
    await page.goto(specimen);
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(html).not.toHaveAttribute("data-design");
    await page.reload();
    expect(await palette(page)).toEqual(original);
  });

  test(`${theme} capture shows every token and respects colour-blind mode`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.goto(`${specimen}?design=premium`);
    const html = page.locator("html");
    await expect(page.getByRole("switch")).toBeChecked();
    const names = await page.locator("[data-token]").evaluateAll((items) => items.map((item) => item.getAttribute("data-token")));
    expect(names.sort()).toEqual(Object.keys(PREMIUM_TOKENS[theme]).sort());
    const pair = await html.evaluate((root) => {
      root.dataset.pnl = "cb";
      const css = getComputedStyle(root);
      return ["laurel", "terracotta"].map((name) => css.getPropertyValue(`--ct-${name}`).trim().toLowerCase());
    });
    expect(pair).toEqual((["laurel-cb", "terracotta-cb"] as const).map((key) =>
      PREMIUM_TOKENS[theme][key].toLowerCase(),
    ));
    await page.getByRole("switch").click();
    await expect(html).not.toHaveAttribute("data-design");
    await page.reload();
    await expect(html).not.toHaveAttribute("data-design");
  });
}
