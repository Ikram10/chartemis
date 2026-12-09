import { expect, test } from "@playwright/test";

/** Live vs Backtest Compare leads with Rule by rule, and warns only on rules kept less often live (from #92). */
test("Compare puts Rule by rule before Side by side, and warns only on rules kept less often live", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/compare");
  const order = await page.locator("main h2").allTextContents();
  const drift = order.indexOf("Rule by rule");
  expect(drift).toBeGreaterThan(-1);
  expect(drift).toBeLessThan(order.indexOf("Side by side"));
  const table = page.getByRole("region", { name: "Rule by rule" });
  await expect(table.getByText(/kept 5 points or more less often live/)).not.toHaveCount(0);
  // A rule kept more often live is marked without the warning.
  await expect(table.getByText("(kept 5 points or more often live)")).toHaveCount(1);
});
