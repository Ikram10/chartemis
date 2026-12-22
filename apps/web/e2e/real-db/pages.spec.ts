import { expect, test, USERS } from "./fixtures";
import { isoDay, lastWeekday, tradeId } from "./seed";
import { ENDPOINT, tokenOf } from "./server";

const newest = tradeId(USERS.veteran, 1), graded = tradeId(USERS.veteran, 20);
const day = isoDay(lastWeekday());

/** Every main page, opened by someone with 1,000 trades. */
const PAGES = [
  "/", "/today", "/today/close", "/trades", "/trades?view=day", "/trades?view=week", `/trades/${graded}`, `/trades/${graded}/edit`, "/notebook", `/notebook/day/${day}`, `/notebook/trade/${graded}`,
  "/progress", "/review", "/reports", "/reports/performance", "/reports/grades", "/models", "/models/slq", "/backtest", "/backtest/compare", "/import", "/add-trade",
  "/settings/accounts", "/settings/risk", "/settings/sessions", "/settings/news", "/settings/instruments", "/settings/tags", "/settings/import-history",
];

for (const path of PAGES) {
  test(`${path.replaceAll(graded, "<trade>").replace(day, "<day>")} opens with 1,000 trades`, async ({ signIn, world }) => {
    const page = await signIn("veteran");
    const response = await page.goto(path);
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("main").getByRole("heading").first()).toBeAttached();
    await expect(page.getByText(/didn.t load|something went wrong|couldn.t be read/i)).toHaveCount(0);
    expect(world.takeErrors()).toEqual([]);
  });
}

for (const path of ["/grade", `/grade/${newest}`, `/grade/${graded}`, "/trades/stops"]) {
  test(`${path.replace(newest, "<ungraded>").replace(graded, "<graded>")} opens with 1,000 trades`, async ({ signIn }) => {
    test.fail(true, "Release blocker: plan 1.2 fixes this.");
    const page = await signIn("veteran");
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/didn.t load|can.t be graded/i)).toHaveCount(0);
  });
}

test("another user reads none of it, and signed-out requests are refused", async ({ signIn, world }) => {
  const page = await signIn("outsider");
  for (const path of [`/trades/${graded}`, `/trades/${graded}/edit`, `/notebook/trade/${graded}`, `/grade/${graded}`]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("body")).not.toContainText("EUR/USD");
  }
  const tables = await world.sql<{ name: string }>("select c.relname::text name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'user_id')");
  expect(tables.length).toBeGreaterThan(25);
  const headers = { Authorization: `Bearer ${tokenOf(USERS.outsider)}` };
  for (const { name } of tables) {
    const mine = await fetch(`${ENDPOINT}/rest/v1/${name}?select=*&user_id=neq.${USERS.outsider.id}`, { headers });
    expect(mine.ok ? ((await mine.json()) as unknown[]).length : 0, `${name}: rows of other users`).toBe(0);
    const anon = await fetch(`${ENDPOINT}/rest/v1/${name}?select=*`);
    expect(anon.ok ? ((await anon.json()) as unknown[]).length : 0, `${name}: rows signed out`).toBe(0);
  }
  const before = await world.sql("select net from trades where id = $1", [graded]);
  await fetch(`${ENDPOINT}/rest/v1/trades?id=eq.${graded}`, { method: "PATCH", headers, body: JSON.stringify({ net: 1 }) });
  expect(await world.sql("select net from trades where id = $1", [graded])).toEqual(before);
});
