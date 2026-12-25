import { expect, test } from "./fixtures";

const PHONE = { width: 375, height: 812 };

test("Tags on a phone: each name has the row to itself, and no word is broken", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.setViewportSize(PHONE);
  await page.goto("/settings/tags");
  const names = page.getByRole("textbox", { name: / tag name$/ });
  await expect(names.first()).toBeVisible();
  const narrow = await names.evaluateAll((els) => els.filter((e) => e.clientWidth < 0.9 * e.closest("li")!.clientWidth).length);
  expect(narrow).toBe(0);
  // Its scope and Archive share the line below the description.
  const row = page.getByRole("listitem").filter({ has: names.first() }).first();
  const scope = (await row.getByRole("button", { name: /applies to/ }).boundingBox())!;
  const archive = (await row.getByRole("button", { name: /^Archive/ }).boundingBox())!;
  expect(Math.abs(scope.y + scope.height / 2 - (archive.y + archive.height / 2))).toBeLessThan(2);
});

test("a table that scrolls sideways fades only at the edge that hides more", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.setViewportSize(PHONE);
  await page.goto("/reports/models");
  const table = page.getByRole("region", { name: /rules missed$/ }).first();
  await expect(table).toHaveAttribute("data-more", "right");
  // Rule cost, the column the page is about, is on screen before any scroll.
  const box = (await table.boundingBox())!;
  const cost = (await table.getByRole("columnheader", { name: "Rule cost" }).boundingBox())!;
  expect(cost.x + cost.width).toBeLessThanOrEqual(box.x + box.width + 1);
  await table.evaluate((e) => (e.scrollLeft = 60));
  await expect(table).toHaveAttribute("data-more", "both");
  await table.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await expect(table).toHaveAttribute("data-more", "left");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(table).not.toHaveAttribute("data-more", /./);
});
