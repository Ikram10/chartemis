import { expect, test, USERS } from "./fixtures";
import { isoDay, lastWeekday, saveAccount, tradeId } from "./seed";
import { ENDPOINT, tokenOf } from "./server";

const graded = tradeId(USERS.veteran, 20);
const day = isoDay(lastWeekday());

/** Every main page, opened by someone with 1,000 trades. */
const PAGES = [
  "/", "/today", "/today/close", "/trades", "/trades/day", "/trades/week", `/trades/${graded}`, `/trades/${graded}/edit`, "/notebook", `/notebook/day/${day}`, `/notebook/trade/${graded}`,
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
for (const path of ["/", "/reports", "/reports/models", "/models", "/models/slq", "/progress", "/review", "/settings/accounts", "/trades", "/trades/day", "/trades/week", "/notebook"]) {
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

/** Readiness plan 3.4: a long history never fills a page. */
test("no page draws more than 5,000 elements with 1,000 trades", async ({ signIn }) => {
  const page = await signIn("veteran");
  for (const path of ["/", "/trades", "/trades/day", "/trades/week", "/notebook", "/grade", "/reports", "/reports/day-time", "/models/slq", "/progress"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.querySelectorAll("*").length), path).toBeLessThan(5000);
  }
});

test("Day & time still plots every trade, and names the one under the pointer", async ({ signIn, world }) => {
  const [{ n }] = (await world.sql<{ n: number }>("select count(*)::int n from trades where user_id = $1 and trade_type = 'live' and closed_at is not null and r is not null and backtest_session_id is null and archived_at is null", [USERS.veteran.id])) as [{ n: number }];
  const page = await signIn("veteran");
  await page.goto("/reports/day-time");
  const plot = page.getByRole("application", { name: /by open time for/ });
  await plot.scrollIntoViewIfNeeded();
  await expect(plot.locator("[data-marks=win]")).toHaveAttribute("d", /^M/);
  const drawn = await plot.locator("[data-marks]").evaluateAll((paths) => paths.map((p) => p.getAttribute("d") ?? ""));
  expect(drawn.reduce((sum, d) => sum + (d.match(/M/g) ?? []).length, 0)).toBe(n);
  await expect(plot.getByText("2R", { exact: true })).toBeVisible();
  // The first win's circle starts at its left edge, 4.7 px from its centre.
  const at = await plot.locator("[data-marks=win]").evaluate((p: SVGPathElement) => {
    const [x, y] = p.getAttribute("d")!.slice(1).split("a")[0]!.split(",").map(Number) as [number, number];
    const box = p.ownerSVGElement!.getBoundingClientRect();
    return { x: box.left + x + 4.7, y: box.top + y };
  });
  await page.mouse.move(at.x, at.y);
  await expect(plot.getByText(/^\+\d+\.\d\dR$/)).toBeVisible();
});

test("the keyboard steps through every trade of a large Day & time plot (Codex, #269)", async ({ signIn }) => {
  const page = await signIn("veteran");
  await page.goto("/reports/day-time");
  for (const name of [/by open time for/, /by .*(duration|held|hold)/i]) {
    const plot = page.getByRole("application", { name });
    await plot.scrollIntoViewIfNeeded();
    await expect(plot.locator("[data-marks=win]")).toHaveAttribute("d", /^M/);
    const named = plot.locator("xpath=..").locator("[aria-live=polite]");
    await expect(named).toHaveText("");
    await plot.press("End");
    await expect(named).toHaveText(/, .+, [+−]?\d+\.\d\dR$/);
    const last = await named.textContent();
    await plot.press("ArrowLeft");
    await expect(named).not.toHaveText(last!);
    await plot.press("ArrowRight");
    await expect(named).toHaveText(last!);
    await plot.press("Escape");
    await expect(named).toHaveText("");
  }
});

test("Trades Day shows a month, reaches earlier ones, and opens a day another month holds", async ({ signIn, world }) => {
  const page = await signIn("veteran");
  await page.goto("/trades/day?side=long");
  const main = page.getByRole("main");
  const first = main.locator("article[id^=day-]").first();
  const newest = (await first.getAttribute("id"))!.slice(4, 11);
  await main.getByRole("link", { name: /^Show earlier: / }).click();
  await expect(main.getByRole("link", { name: /^Show later: / })).toBeVisible();
  await expect(page).toHaveURL(/side=long/);
  // The month is named, and the keyboard follows it: the pressed link is a month away now.
  const heading = main.locator("[data-month-heading]");
  await expect(heading).toHaveText(/^[A-Z][a-z]+ 20\d\d$/);
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const months = await main.locator("article[id^=day-]").evaluateAll((els) => [...new Set(els.map((e) => e.id.slice(4, 11)))]);
  expect(months).toHaveLength(1);
  expect(months[0]! < newest).toBe(true);
  // A whole month, where the newest may have only begun.
  expect(await page.evaluate(() => document.querySelectorAll("*").length)).toBeLessThan(5000);
  const old = (await world.sql<{ d: string }>("select to_char(max(closed_at) at time zone 'Europe/London', 'YYYY-MM-DD') d from trades where user_id = $1 and closed_at < now() - interval '200 days'", [USERS.veteran.id]))[0]!.d;
  await page.goto(`/trades/day#day-${old}`);
  await expect(page).toHaveURL(new RegExp(`month=${old.slice(0, 7)}#day-${old}$`));
  await expect(main.locator(`#day-${old}`)).toHaveAttribute("data-expanded", "true");
  expect(world.takeErrors()).toEqual([]);
});

test("insights that fail say so and try again", async ({ signIn, world }) => {
  const page = await signIn("veteran");
  await page.goto(`/trades/${tradeId(USERS.veteran, 20)}`);
  await page.waitForLoadState("networkidle");
  const stop = world.failReads((r) => r.includes("history_"));
  await page.getByRole("button", { name: "Insights", exact: true }).click();
  await expect(page.getByText("They couldn't be worked out just now.")).toBeVisible();
  stop();
  world.takeErrors();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: /^Insights \d/ })).toBeVisible();
});

test("the Trades search finds words in notes, however old the trade", async ({ signIn, world }) => {
  const id = tradeId(USERS.veteran, 900);
  const [folder] = await world.sql<{ id: string }>("select id from note_folders where user_id = $1 and kind = 'trade'", [USERS.veteran.id]);
  test.skip(!folder, "no Trade Notes folder seeded");
  await world.sql("insert into notes (id, user_id, folder_id, trade_id, title, body, body_text) values (gen_random_uuid(), $1, $2, $3, 'Zebra_50% sweep', '{\"type\":\"doc\",\"content\":[]}', 'waited for the quokka')", [USERS.veteran.id, folder!.id, id]);
  const page = await signIn("veteran");
  await page.goto("/trades");
  const search = page.getByRole("searchbox", { name: /Search trades/ });
  for (const words of ["quokka", "eur/usd QUOKKA", "zebra_50%"]) {
    await search.fill(words);
    await expect(page.getByText(/^1 of [\d,]+ matching$/)).toBeVisible();
    await expect(page.locator(`[data-trades-table-records] a[href="/trades/${id}"]:visible`).first()).toBeVisible();
  }
  await search.fill("zebraX50");
  await expect(page.getByText(/^0 of [\d,]+ matching$/)).toBeVisible();
  await world.sql("delete from notes where trade_id = $1", [id]);
  expect(world.takeErrors()).toEqual([]);
});

test("a trade's insights load when they are opened", async ({ signIn, world }) => {
  const page = await signIn("veteran");
  const reads: string[] = [];
  const stop = world.failReads((r) => { reads.push(r); return false; });
  await page.goto(`/trades/${graded}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Insights", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Insights \d/ })).toBeVisible();
  stop();
  expect(reads.some((r) => r.includes("rpc/history_trades"))).toBe(true);
  expect(world.takeErrors()).toEqual([]);
});

test("Grade opens with 1,000 trades, and its queue agrees with the menu, the oldest ungraded included", async ({ signIn, world }) => {
  const page = await signIn("veteran");
  await page.goto("/grade");
  // 4 new and 3 of the oldest: the queue must reach past every graded trade between them.
  await expect(page.getByText("Trade 1 of 7")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Grade/ }).filter({ visible: true }).first()).toContainText("7");
  await page.getByRole("button", { name: "All trades" }).click();
  await expect(page.getByRole("menuitem")).toHaveCount(7);
  await expect(page.locator(`[role=menuitem][href="/grade/${tradeId(USERS.veteran, 1000)}"]`)).toHaveCount(1);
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

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("a tapped trade stays named on Day & time, and Insights fits the screen", async ({ signIn }) => {
    const page = await signIn("veteran");
    await page.goto("/reports/day-time");
    const plot = page.getByRole("application", { name: /by open time for/ });
    await plot.scrollIntoViewIfNeeded();
    await expect(plot.locator("[data-marks=win]")).toHaveAttribute("d", /^M/);
    const at = await plot.locator("[data-marks=win]").evaluate((p: SVGPathElement) => {
      const [x, y] = p.getAttribute("d")!.slice(1).split("a")[0]!.split(",").map(Number) as [number, number];
      const box = p.ownerSVGElement!.getBoundingClientRect();
      return { x: box.left + x + 4.7, y: box.top + y };
    });
    await page.touchscreen.tap(at.x, at.y);
    const named = plot.getByText(/^\+\d+\.\d\dR$/);
    await expect(named).toBeVisible();
    await page.waitForTimeout(300);
    await expect(named).toBeVisible();
    if (process.env.ZZ_OUT) await page.screenshot({ path: `${process.env.ZZ_OUT}/tap-375.png` });

    await page.goto(`/trades/${tradeId(USERS.veteran, 20)}`);
    await page.getByRole("button", { name: "Insights", exact: true }).click();
    const box = (await page.getByText("Insights · from your fills").locator("xpath=ancestor::*[@data-slot='popover-content'][1]").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  });
});

test("a note search asked again is searched again, and nothing is exported from the old answer (Codex, #268)", async ({ signIn }) => {
  const page = await signIn("trader");
  await page.goto("/trades");
  await page.waitForLoadState("networkidle");
  const search = page.getByRole("searchbox", { name: /^Search trades/ });
  const searching = page.getByText("searching notes…").first();
  await search.fill("zzznowhere");
  await expect(page.getByText(/^0 of \d+ matching$/)).toBeVisible();
  await search.fill("");
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/trades", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await search.fill("zzznowhere");
  await expect(searching).toBeAttached();
  await expect(page.getByRole("button", { name: /Export CSV/ })).toBeDisabled();
  release();
  await expect(searching).toHaveCount(0);
});

test("a quick search hides the moved-stop line, which counts every trade in view (Codex, #270)", async ({ signIn, world }) => {
  const id = tradeId(USERS.trader, 30);
  const [was] = await world.sql<{ stop: number; risk: number; r: number }>("select stop::float8, risk::float8, r::float8 from trades where id = $1", [id]);
  await world.sql("update trades set stop = entry - (case direction when 'long' then 1 else -1 end) * 0.00005, risk = 25, r = net / 25 where id = $1", [id]);
  try {
    const page = await signIn("trader");
    await page.goto("/trades");
    const line = page.getByText(/in view ha(s a stop|ve stops) that looks? moved/);
    await expect(line).toBeVisible();
    const search = page.getByRole("searchbox", { name: /^Search trades/ });
    await search.fill("zzznomatch");
    await expect(line).toHaveCount(0);
    await search.fill("");
    await expect(line).toBeVisible();
  } finally {
    await world.sql("update trades set stop = $2, risk = $3, r = $4 where id = $1", [id, was!.stop, was!.risk, was!.r]);
  }
});
