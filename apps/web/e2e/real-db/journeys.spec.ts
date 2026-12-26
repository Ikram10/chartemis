import type { Locator, Page } from "@playwright/test";
import { expect, test, USERS } from "./fixtures";
import { CTRADER_HEADER, isoDay, lastWeekday, saveAccount, tradeId } from "./seed";

/** The everyday journeys, each checked in the database as well as on the page. */

const trade = (n: number) => tradeId(USERS.trader, n);
const visible = (l: Locator) => l.filter({ visible: true }).first();

async function pick(page: Page, label: RegExp, option: string) {
  await visible(page.getByLabel(label)).click();
  await visible(page.getByRole("option", { name: option })).click();
}
/** Waits for a stored value, so a journey never depends on how long a save takes. */
const stored = <T,>(read: () => Promise<T>) => expect.poll(read, { timeout: 10_000 });

test.afterEach(async ({ world }) => {
  expect(world.takeErrors(), "requests refused behind the page").toEqual([]);
});

test("add a trade: money and R after commission are stored", async ({ signIn, world }) => {
  const started = new Date();
  const page = await signIn("trader");
  await page.goto("/add-trade");
  await pick(page, /^Pair/, "EUR/USD");
  await pick(page, /^Model/, "SLQ");
  await page.locator("input[type=date]").first().fill(isoDay(lastWeekday()));
  for (const [fill, time, price] of [[1, "08:30", "1.08500"], [2, "09:15", "1.08700"]] as const) {
    await page.getByLabel(`Fill ${fill} time`).fill(time);
    await page.getByLabel(`Fill ${fill} price`).fill(price);
    await page.getByLabel(`Fill ${fill} lots`).fill("5");
    await page.getByLabel(`Fill ${fill} commission`).fill("12.5");
  }
  await page.getByLabel(/^Stop loss/).fill("1.08400");
  await page.getByLabel(/^Target/).fill("1.08700");
  await page.getByRole("button", { name: "Save trade" }).click();
  const read = () => world.sql("select round(gross::numeric, 2)::float8 gross, round(net::numeric, 2)::float8 net, round(risk::numeric, 2)::float8 risk, round(r::numeric, 4)::float8 r, result, stop_source from trades where user_id = $1 and created_at > $2", [USERS.trader.id, started]);
  // 20 pips × $10 × 5 lots = $1,000, less $25 commission, on 10 pips of risk ($500).
  await stored(read).toEqual([{ gross: 1000, net: 975, risk: 500, r: 1.95, result: "win", stop_source: "typed" }]);
  await expect(page).not.toHaveURL(/add-trade/);
});

test("edit a graded trade: its R changes and its saved grade doesn't", async ({ signIn, world }) => {
  const read = () => world.sql<{ r: number; grade: string }>("select t.r::float8 r, md5(v.snapshot::text) grade from trades t join trade_reviews v on v.trade_id = t.id where t.id = $1", [trade(21)]);
  const [before] = await read();
  const page = await signIn("trader");
  await page.goto(`/trades/${trade(21)}/edit`);
  const stop = page.locator("input[id$=-stop]").first();
  const [{ entry, direction }] = (await world.sql<{ entry: number; direction: string }>("select entry::float8 entry, direction from trades where id = $1", [trade(21)])) as [{ entry: number; direction: string }];
  await stop.fill((entry - (direction === "long" ? 1 : -1) * 0.004).toFixed(5));
  await page.getByRole("button", { name: "Save changes" }).click();
  await stored(async () => (await read())[0]!.r).not.toBe(before!.r);
  const [after] = await read();
  expect(after!.grade).toBe(before!.grade);
});

test("grade a trade: verdict, rules and tags are stored and the queue moves on", async ({ signIn, world }) => {
  const count = async () => (await world.sql<{ n: number }>("select count(*)::int n from trade_reviews where user_id = $1", [USERS.trader.id]))[0]!.n;
  const before = await count();
  const page = await signIn("trader");
  await page.goto("/grade");
  await visible(page.getByRole("button", { name: /^Mark all \d+ met/ })).click();
  for (const tag of [/London sweep Asia/, /Pro trend/, /^Calm/]) await visible(page.getByRole("button", { name: tag }).or(page.getByRole("radio", { name: tag }))).click();
  const first = await page.getByRole("heading", { level: 1 }).first().innerText();
  // A Save within 400 ms of a mark is ignored on purpose.
  await page.waitForTimeout(500);
  await visible(page.getByRole("button", { name: "Save & next" })).click();
  await stored(count).toBe(before + 1);
  const [grade] = await world.sql<{ verdict: string; passed: number; total: number; rules: number }>(
    "select verdict, score_passed passed, score_total total, (select count(*)::int from trade_rule_results x where x.trade_id = v.trade_id) rules from trade_reviews v where user_id = $1 order by graded_at desc limit 1",
    [USERS.trader.id],
  );
  expect(grade).toMatchObject({ verdict: "ok" });
  expect(grade!.passed).toBe(grade!.total);
  expect(grade!.rules).toBeGreaterThan(5);
  await expect(page.getByRole("heading", { level: 1 }).first()).not.toHaveText(first);
});

test("import a cTrader file, import it again, then undo it", async ({ signIn, world }) => {
  const on = isoDay(lastWeekday());
  const row = (id: string, side: string, lots: number, open: string, entry: number, close: string, exit: number, profit: number, commission: number, swap: number, stop: number, target: number) =>
    [id, "EURUSD.raw", side, lots, `${on}T${open}`, entry, `${on}T${close}`, exit, profit, commission, swap, profit + commission + swap, stop, target, "", "", "", "ctrader"].join(",");
  const file = [
    CTRADER_HEADER,
    row("9001", "Sell", 5, "10:42:00", 1.08425, "11:57:00", 1.08225, 1000, -25, 0, 1.08525, 1.08225),
    // One position closed in two parts.
    row("9002", "Buy", 2.5, "15:00:00", 1.08, "15:30:00", 1.082, 500, -12.5, -3, 1.079, 1.084),
    row("9002", "Buy", 2.5, "15:00:00", 1.08, "16:30:00", 1.084, 1000, -12.5, -3, 1.079, 1.084),
  ].join("\n");
  const imported = () => world.sql("select position_id, round(net::numeric, 2)::float8 net, round(r::numeric, 4)::float8 r, stop_source from trades where user_id = $1 and position_id in ('9001', '9002') and archived_at is null order by 1", [USERS.trader.id]);
  const page = await signIn("trader");
  const choose = async () => {
    await page.goto("/import");
    // A file chosen before the page is interactive is lost, so choose it until the preview answers.
    await expect(async () => {
      await page.locator("input[type=file]").first().setInputFiles({ name: "history.csv", mimeType: "text/csv", buffer: Buffer.from(file) });
      await expect(page.getByRole("heading", { name: "history.csv" })).toBeVisible({ timeout: 2_000 });
    }).toPass();
  };
  await choose();
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await stored(imported).toEqual([
    { position_id: "9001", net: 975, r: 1.95, stop_source: "inferred" },
    { position_id: "9002", net: 1469, r: 2.938, stop_source: "inferred" },
  ]);
  await choose();
  await expect(page.getByRole("main")).toContainText(/Already in \(skipped\)\s*3|nothing new/i);
  // An old Settings link opens Import, where past imports are.
  await page.goto("/settings/import-history");
  await expect(page).toHaveURL(/\/import$/);
  await visible(page.getByRole("button", { name: /Undo/ })).click();
  await page.getByRole("button", { name: /undo/i }).filter({ visible: true }).last().click();
  await stored(imported).toEqual([]);
});

test("a trade note is saved and is there after a reload", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto(`/notebook/trade/${trade(12)}`);
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.type("Swept the low, then closed back inside.");
  await stored(() => world.sql("select body_text from notes where trade_id = $1", [trade(12)])).toEqual([{ body_text: "Swept the low, then closed back inside." }]);
  await expect(page.getByRole("status").filter({ hasText: "Saved" }).first()).toBeVisible();
  await page.reload();
  await expect(page.locator(".ProseMirror").first()).toContainText("Swept the low");
});

test("plan the day, then close it", async ({ signIn, world }) => {
  const read = () => world.sql("select plan like '%above 1.0850%' plan, plan_first_saved_at is not null first, closed_at is not null closed from daily_entries where user_id = $1 order by day desc limit 1", [USERS.trader.id]);
  const page = await signIn("trader");
  await page.goto("/today");
  await page.locator("textarea").first().fill("Long bias above 1.0850");
  await page.getByRole("button", { name: "Save plan" }).click();
  await stored(read).toEqual([{ plan: true, first: true, closed: false }]);
  await page.goto("/today/close");
  await page.getByRole("button", { name: /Close day/ }).click();
  await stored(read).toEqual([{ plan: true, first: true, closed: true }]);
});

test("save the weekly review", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto("/review");
  await visible(page.getByRole("textbox")).fill("Waited for the sweep");
  await page.getByRole("button", { name: "Save review" }).click();
  await stored(() => world.sql("select extract(isodow from week_start)::int weekday, rev from weekly_reviews where user_id = $1", [USERS.trader.id])).toEqual([{ weekday: 1, rev: 1 }]);
});

test("copy a week, a month and a trade as text: their figures, grades and notes, and no notes in privacy mode", async ({ signIn, world, baseURL }) => {
  const [t] = await world.sql<{ monday: string }>(
    "select to_char(date_trunc('week', closed_at), 'YYYY-MM-DD') monday from trades where id = $1",
    [trade(25)],
  );
  await world.sql(
    "insert into notes (id, user_id, folder_id, trade_id, title, body, body_text) select gen_random_uuid(), $1::uuid, id, $2, 'Note', '{\"type\":\"doc\",\"content\":[]}', 'waited for the wombat' from note_folders where user_id = $1 and kind = 'trade'",
    [USERS.trader.id, trade(25)],
  );
  const page = await signIn("trader");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL! });
  const copied = async (path: string) => {
    await page.goto(path);
    await visible(page.getByRole("button", { name: "Copy summary" })).click();
    await expect(page.getByRole("status").filter({ hasText: /^Copied/ })).toBeAttached();
    return page.evaluate(() => navigator.clipboard.readText());
  };
  for (const path of [`/review/${t!.monday}`, `/trades/${trade(25)}`]) {
    const text = await copied(path);
    expect(text, path).toMatch(/- Verdict: \S/);
    if (!path.startsWith("/trades")) expect(text, path).toContain("> waited for the wombat");
    expect(text, path).not.toContain("Live 100k");
  }
  await page.getByRole("button", { name: /Privacy/ }).first().click();
  const hidden = await copied(`/review/${t!.monday}`);
  expect(hidden).toContain("Privacy mode is on");
  expect(hidden).not.toContain("wombat");
  await world.sql("delete from notes where trade_id = $1", [trade(25)]);

  // Last month is due whatever day this runs, and the long history always has trades in it.
  await signIn("veteran");
  const [m] = await world.sql<{ month: string }>("select to_char(date_trunc('month', now()) - interval '1 month', 'YYYY-MM-DD') as month");
  const recap = await copied(`/reports/recaps/monthly-${m!.month}`);
  expect(recap).toMatch(/^# Monthly recap/);
  expect(recap).toMatch(/- Verdict: \S/);
  expect(recap).not.toContain("Live 100k");
});

test("backtest: start a session, log a trade in it, and keep it out of Trades", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto("/backtest/new");
  await pick(page, /^Model/, "SLQ");
  await page.locator("input[id$=-name]").first().fill("January replay");
  const dates = page.locator("input[type=date]");
  await dates.nth(0).fill("2026-01-05");
  await dates.nth(1).fill("2026-01-30");
  await page.getByRole("button", { name: "Create session" }).click();
  await page.waitForURL(/backtest\/[0-9a-f-]{36}/);
  await pick(page, /^Pair/, "EUR/USD");
  for (const [label, value] of [[/^Open/, "08:30"], [/^Close/, "09:30"], [/^Entry/, "1.08500"], [/^Stop/, "1.08400"], [/^Target/, "1.08700"], [/^Exit/, "1.08700"]] as const) await visible(page.getByLabel(label)).fill(value);
  await page.getByRole("button", { name: "Save and grade" }).click();
  const read = () => world.sql<{ id: string }>("select id, sized_balance::float8 balance, backtest_session_id is not null in_session from trades where user_id = $1 and backtest_session_id is not null", [USERS.trader.id]);
  await stored(read).toEqual([{ id: expect.any(String), balance: 100_000, in_session: true }]);
  const [saved] = await read();
  await page.goto("/trades");
  await expect(page.getByRole("main").getByRole("heading").first()).toBeAttached();
  await expect(page.locator(`a[href*="${saved!.id}"]`)).toHaveCount(0);
});

test("add a prop challenge account from a blueprint", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto("/settings/accounts/add");
  const next = () => visible(page.getByRole("button", { name: "Continue" }).or(page.getByRole("link", { name: "Continue" }))).click();
  await visible(page.getByRole("button", { name: /Prop challenge/ }).or(page.getByRole("radio", { name: /Prop challenge/ }))).click();
  await next();
  await page.waitForURL(/\/size/);
  await visible(page.getByLabel(/name/i)).fill("Challenge 100k");
  await page.getByText("100k", { exact: true }).first().click();
  await next();
  await page.waitForURL(/\/rules/);
  await page.getByRole("button", { name: /^(Create|Add|Save)/ }).filter({ visible: true }).last().click();
  await stored(() => world.sql("select initial_balance::float8 size, (select count(*)::int from account_rules r where r.account_id = a.id) rules from accounts a where user_id = $1 and name = 'Challenge 100k'", [USERS.trader.id])).toEqual([{ size: 100_000, rules: 1 }]);
});

test("change a setting: it is stored and survives a reload", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await page.goto("/settings/risk");
  const risk = page.getByRole("spinbutton", { name: "Risk per trade, %", exact: true });
  await risk.fill("0.75");
  await risk.press("Enter");
  await stored(() => world.sql("select max_risk_pct::float8 risk from trading_settings where user_id = $1", [USERS.trader.id])).toEqual([{ risk: 0.75 }]);
  await page.reload();
  await expect(risk).toHaveValue("0.75");
});


test("the account page and Today agree after losses, a payout and a reset", async ({ signIn, world, baseURL }) => {
  const id = await saveAccount(world.db, USERS.trader, "FTMO sum check", "prop_challenge", {
    daily_loss_pct: 5, daily_loss_basis: "start_of_day_balance", daily_reset_time: "00:00", daily_reset_tz: "Europe/Prague",
    max_loss_pct: 10, max_loss_kind: "static", min_trading_days: 4,
  });
  // Two losing days before today: $3,050 in all.
  const day = lastWeekday(), before = lastWeekday(day);
  for (const [n, at, net] of [[21, before, -2000], [22, day, -1050]] as const) {
    await world.sql(
      `insert into trades (id, user_id, account_id, instrument_id, symbol, discretionary, direction, trade_type, opened_at, closed_at, entry, exit, lots, stop, no_stop, risk, gross, commission, swap, net, r, r_status, result, pips, source, stop_source, hand_edited, rev)
       select ('d' || substr(id::text, 2))::uuid, user_id, $2, instrument_id, symbol, true, direction, trade_type, $3::timestamptz, $3::timestamptz + interval '1 hour', entry, exit, lots, stop, no_stop, risk, $4, 0, 0, $4, -1, 'ok', 'loss', pips, 'manual', 'typed', false, 1
       from trades where id = $1`,
      [trade(n), id, `${isoDay(at)}T10:00:00Z`, net],
    );
  }
  const page = await signIn("trader");
  // The header shows this account alone.
  await page.context().addCookies([{ name: "chartemis.accounts", value: id, url: baseURL! }]);
  const accountPage = async () => {
    await page.goto(`/settings/accounts/${id}`);
    return page.getByRole("main");
  };
  await expect(await accountPage()).toContainText("$96,950");
  await expect(page.getByRole("main")).toContainText("2 days · minimum 4");
  await page.goto("/settings/accounts");
  await expect(page.getByRole("row").filter({ hasText: "FTMO sum check" })).toContainText("$96,950");
  // $3,050 is gone from the $10,000 the account may lose in all: both pages say $6,950 is left.
  await expect(await accountPage()).toContainText("$6,950");
  await page.goto("/today");
  await expect(page.getByRole("main")).toContainText("$6,950");
  // Your own 2% daily stop comes before the firm's limits: both pages lead with the same figure.
  await expect(page.getByRole("region", { name: "Can still lose today" })).toContainText("$1,939");
  await expect(page.getByRole("region", { name: "Can still lose today" })).toContainText("before your daily stop");
  await expect(await accountPage()).toContainText("$1,939");
  await expect(page.getByRole("main")).toContainText("Your 2% daily stop comes first.");

  await world.sql("insert into prop_transactions (user_id, account_id, kind, amount, occurred_on) values ($1, $2, 'payout', 950, $3)", [USERS.trader.id, id, isoDay(day)]);
  await expect(await accountPage()).toContainText("$96,000");
  await expect(page.getByRole("main")).toContainText("A payout lowers the balance");
  await world.sql("insert into prop_transactions (user_id, account_id, kind, amount, occurred_on) values ($1, $2, 'reset', 100, $3)", [USERS.trader.id, id, isoDay(day + 86_400_000)]);
  await expect(await accountPage()).toContainText("$100,000");
});

test("an account with no firm rules shows your daily stop on its page too", async ({ signIn, world, baseURL }) => {
  const id = await saveAccount(world.db, USERS.trader, "No firm rules", "personal");
  const page = await signIn("trader");
  await page.context().addCookies([{ name: "chartemis.accounts", value: id, url: baseURL! }]);
  await page.goto("/today");
  await expect(page.getByRole("region", { name: "Can still lose today" })).toContainText("$2,000");
  await page.goto(`/settings/accounts/${id}`);
  await expect(page.getByRole("main")).toContainText("$2,000");
  await expect(page.getByRole("main")).toContainText("Before your 2% daily stop.");
  await world.sql("delete from accounts where id = $1", [id]);
});

test("with no settings saved yet, a payout counts on the Dashboard as it does on the account page", async ({ signIn, world, baseURL }) => {
  const user = USERS.outsider;
  expect(await world.sql("select 1 from trading_settings where user_id = $1", [user.id])).toEqual([]);
  // The first visit makes the account types, as for any new user.
  const page = await signIn("outsider");
  await page.goto("/settings/accounts");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect.poll(async () => (await world.sql("select 1 from account_types where user_id = $1", [user.id])).length).toBeGreaterThan(0);
  const id = await saveAccount(world.db, user, "First challenge", "prop_challenge", { max_loss_pct: 10, max_loss_kind: "static" });
  await world.sql("insert into prop_transactions (user_id, account_id, kind, amount, occurred_on) values ($1, $2, 'payout', 950, $3)", [user.id, id, isoDay(lastWeekday())]);
  await page.context().addCookies([{ name: "chartemis.accounts", value: id, url: baseURL! }]);
  for (const path of [`/settings/accounts/${id}`, "/"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toContainText("$99,050");
  }
  await world.sql("delete from prop_transactions where account_id = $1", [id]);
  await world.sql("delete from accounts where id = $1", [id]);
});

test("an account's breakeven threshold is set on the account itself", async ({ signIn, world }) => {
  const [account] = await world.sql<{ id: string }>("select id from accounts where user_id = $1 and status = 'active' order by created_at limit 1", [USERS.trader.id]);
  const band = () => world.sql("select breakeven_r::float8 b from accounts where id = $1", [account!.id]);
  const page = await signIn("trader");
  // An old link to Settings → Trading opens Accounts.
  await page.goto("/settings/trading");
  await expect(page).toHaveURL(/\/settings\/accounts$/);
  const save = async (value: string) => {
    await page.goto(`/settings/accounts/${account!.id}/edit`);
    await page.getByLabel(/^Breakeven threshold/).fill(value);
    await page.getByRole("button", { name: /^Save/ }).click();
  };
  await save("2");
  await expect(page.getByText("Breakeven threshold must be between 0 and 1R, with at most 3 decimals.").first()).toBeVisible();
  await stored(band).toEqual([{ b: 0.1 }]);
  await save("0.15");
  await stored(band).toEqual([{ b: 0.15 }]);
  await save("0.1");
  await stored(band).toEqual([{ b: 0.1 }]);
});
