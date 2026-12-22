import { expect, test, USERS } from "./fixtures";
import { isoDay, lastWeekday, saveAccount, tradeId } from "./seed";
import { ENDPOINT, tokenOf } from "./server";

const graded = tradeId(USERS.veteran, 20);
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

/** A trade saved between the two reads: its new fills must never split its old result, for a long history or a short one. The save time is left alone: a slow save can carry an earlier one than the last (Codex, #267). */
for (const [who, read] of [["veteran", "rpc/history_fills"], ["trader", "trade_legs?"]] as const) {
  test(`the Dashboard says so when a trade changes while it loads (${who})`, async ({ signIn, world }) => {
    const page = await signIn(who);
    const note = page.getByText("Your fills couldn't be read just now");
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(note).toHaveCount(0);
    let saved: Promise<unknown> | null = null;
    const stop = world.failReads((r) => {
      if (r.includes(read)) saved ??= world.db.query("update public.trades set gross = gross + 10, net = net + 10 where id = $1", [tradeId(USERS[who], 20)]);
      return false;
    });
    await page.goto("/");
    await expect(note).toBeVisible();
    stop();
    expect(saved).not.toBeNull();
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(note).toHaveCount(0);
  });
}

/** Readiness plan 3.3: a longer history is a longer answer, never more requests. */
for (const path of ["/", "/reports", "/reports/models", "/models", "/models/slq", "/progress", "/review", "/settings/accounts"]) {
  test(`${path} makes no more reads with 1,000 trades than with 40`, async ({ signIn, world }) => {
    const reads: Record<string, number> = { trader: 0, veteran: 0 };
    for (const who of ["trader", "veteran"] as const) {
      const page = await signIn(who);
      const stop = world.failReads((r) => {
        if (/^GET (trades|trade_\w+|tags)\?|rpc\/history_/.test(r)) reads[who]!++;
        return false;
      });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      stop();
    }
    expect(reads.trader).toBeGreaterThan(0);
    expect(reads.veteran).toBeLessThanOrEqual(reads.trader!);
  });
}

test("Grade opens with 1,000 trades, and its queue agrees with the menu, the oldest ungraded included", async ({ signIn, world }) => {
  const page = await signIn("veteran");
  await page.goto("/grade");
  // 4 new and 3 of the oldest: the queue must reach past every graded trade between them.
  await expect(page.getByRole("navigation", { name: "Trades to grade" })).toContainText("7 to grade");
  await expect(page.getByRole("link", { name: /^Grade/ }).filter({ visible: true }).first()).toContainText("7");
  await expect(page.locator(`a[href="/grade/${tradeId(USERS.veteran, 1000)}"]`)).toHaveCount(1);
  expect(world.takeErrors()).toEqual([]);
});

for (const [name, n] of [["the newest ungraded", 1], ["a recent graded", 20], ["an old graded", 700], ["the oldest ungraded", 1000]] as const) {
  test(`${name} trade opens for grading with 1,000 trades`, async ({ signIn, world }) => {
    const page = await signIn("veteran");
    await page.goto(`/grade/${tradeId(USERS.veteran, n)}`);
    await expect(page.getByRole("radiogroup").first()).toBeVisible();
    await expect(page.getByText(/didn.t load|can.t be graded/i)).toHaveCount(0);
    expect(world.takeErrors()).toEqual([]);
  });
}

test("a trade opens for grading while an empty account is selected, and a backtest one is refused", async ({ signIn, world, baseURL }) => {
  const empty = await saveAccount(world.db, USERS.veteran, "Empty", "personal");
  const page = await signIn("veteran");
  await page.context().addCookies([{ name: "chartemis.accounts", value: empty, url: baseURL! }]);
  await page.goto("/grade");
  await expect(page.getByRole("main").getByText("No trades to grade yet")).toBeVisible();
  await page.goto(`/grade/${tradeId(USERS.veteran, 1)}`);
  await expect(page.getByRole("link", { name: "Back to the trade" })).toBeVisible();
  await world.sql("update trades set account_id = $1 where id = $2", [world.veteran.replay, tradeId(USERS.veteran, 2)]);
  await page.goto(`/grade/${tradeId(USERS.veteran, 2)}`);
  await expect(page.getByRole("main").getByText(/on a backtest account/)).toBeVisible();
  await world.sql("update trades set account_id = $1 where id = $2", [world.veteran.live, tradeId(USERS.veteran, 2)]);
  await world.sql("update accounts set status = 'archived' where id = $1", [empty]);
});

test("an old trade graded again saves and returns to its page", async ({ signIn, world }) => {
  const old = tradeId(USERS.veteran, 700);
  const read = async () => (await world.sql<{ at: string }>("select graded_at::text at from trade_reviews where trade_id = $1", [old]))[0]!.at;
  const before = await read();
  const page = await signIn("veteran");
  await page.goto(`/grade/${old}`);
  await expect(page.getByRole("link", { name: "Back to the trade" })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(`/trades/${old}`);
  expect(await read()).not.toBe(before);
  expect(world.takeErrors()).toEqual([]);
});

test("Check stops checks every unconfirmed stop, however old", async ({ signIn, world }) => {
  const page = await signIn("veteran");
  await page.goto("/trades/stops");
  // Every tenth of the 1,000 trades is an import nobody confirmed.
  await expect(page.getByRole("main")).toContainText(/\d+ other imported stops are unconfirmed|stops look moved/);
  await expect(page.getByRole("main")).not.toContainText(/weren't checked/);
  expect(world.takeErrors()).toEqual([]);
});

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
