import type { Page } from "@playwright/test";
import { expect, test, USERS, type World } from "./fixtures";
import { CTRADER_HEADER, tradeId } from "./seed";

/**
 * Readiness plan 1.4: a part of a page whose data can't be read says so in its place, with Try again.
 * Each test makes one real read fail, looks for the line, then lets the read work and tries again.
 */
const LEDGER = (r: string) => r === "POST rpc/history_balances";
const JOURNAL = (r: string) => r.startsWith("GET daily_entries?select=day,plan_first_saved_at,closed_at");
const REVIEWS = (r: string) => r.startsWith("GET weekly_reviews");

async function failing(world: World, match: (r: string) => boolean, during: () => Promise<void>) {
  let hits = 0;
  const restore = world.failReads((r) => match(r) && ++hits > 0);
  try {
    await during();
  } finally {
    restore();
  }
  expect(hits, "the read this test is about").toBeGreaterThan(0);
  world.takeErrors();
}
const line = (page: Page, what: string) => page.getByRole("main").getByRole("status").filter({ hasText: `${what} couldn't be read.` });

test("Today keeps its calendar and says the limits couldn't be read; Try again brings them back", async ({ signIn, world }) => {
  const page = await signIn("trader");
  const unread = line(page, "What your accounts can still lose today");
  await failing(world, LEDGER, async () => {
    await page.goto("/today");
    await expect(unread).toBeVisible();
  });
  await unread.getByRole("button", { name: "Try again" }).click();
  await expect(unread).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("Risk per trade");
});

test("the account pages never show a full balance when the trades can't be read", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await failing(world, LEDGER, async () => {
    await page.goto(`/settings/accounts/${world.trader.live}`);
    await expect(line(page, "This account's balance and limits")).toBeVisible();
    await page.goto("/settings/accounts");
    await expect(line(page, "Your balances")).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "Live 100k" })).toContainText("Not read");
  });
});

test("the weekly review leaves the journal out instead of showing 0 of 5", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await failing(world, JOURNAL, async () => {
    await page.goto("/review");
    await expect(line(page, "Your journal")).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText("0 of 5");
    await page.goto("/progress");
    await expect(line(page, "Your progress")).toBeVisible();
  });
});

test("an unread weekly review never looks like having none", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await failing(world, REVIEWS, async () => {
    await page.goto("/today");
    await expect(page.getByRole("main").getByText("Your rule couldn't be read.")).toBeVisible();
    await page.goto("/notebook/folder/weekly");
    await expect(page.getByText("Your weekly reviews couldn't be read.").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("No weekly reviews yet").filter({ visible: true })).toHaveCount(0);
  });
});

test("Reports says the balance couldn't be read, not that it needs one currency", async ({ signIn, world }) => {
  const page = await signIn("trader");
  await failing(world, LEDGER, async () => {
    await page.goto("/reports/performance");
    await expect(page.getByLabel("Decision figures").filter({ visible: true }).first()).toContainText("balance couldn't be read");
    await expect(page.getByLabel("Decision figures").filter({ visible: true }).first()).not.toContainText("needs one currency");
  });
});

test("an import blames the read, not the file", async ({ signIn, world }) => {
  const page = await signIn("trader");
  const file = [
    CTRADER_HEADER,
    "7001,EURUSD.raw,Buy,1,2026-11-19T10:42:00,1.08425,2026-11-19T11:57:00,1.08625,200,-5,0,195,1.08325,1.08625,,,,ctrader",
  ].join("\n");
  await failing(world, (r) => r.startsWith("GET trades?select=id,position_id,hand_edited"), async () => {
    await page.goto(`/import?account=${world.trader.live}`);
    await expect(async () => {
      await page.locator("input[type=file]").first().setInputFiles({ name: "history.csv", mimeType: "text/csv", buffer: Buffer.from(file) });
      await expect(page.getByText("Your trades couldn't be read just now. Try again.")).toBeVisible({ timeout: 2_000 });
    }).toPass();
  });
});

test("Backtesting names the sessions instead of calling every trade ungraded", async ({ signIn, world }) => {
  const { replay, live } = world.trader, trade = tradeId(USERS.trader, 30);
  const [session] = await world.sql<{ id: string }>(
    `insert into backtest_sessions (id, user_id, account_id, model_id, name, studied_on, range_from, range_to)
     select gen_random_uuid(), user_id, $1, model_id, 'Unread replay', '2026-02-01', '2026-01-05', '2026-01-30' from trades where id = $2 returning id`,
    [replay, trade],
  );
  await world.db.exec("set session_replication_role = replica");
  await world.sql("update trades set account_id = $1, backtest_session_id = $2 where id = $3", [replay, session!.id, trade]);
  const page = await signIn("trader");
  await failing(world, (r) => r.startsWith("GET trade_reviews"), async () => {
    await page.goto("/backtest");
    await expect(line(page, "Your backtest grades")).toBeVisible();
    await expect(page.getByRole("link", { name: "Unread replay" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "New session" })).toBeVisible();
    await page.goto(`/backtest/${session!.id}/stats`);
    await expect(line(page, "This session's grades")).toBeVisible();
  });
  await world.sql("update trades set account_id = $1, backtest_session_id = null where id = $2", [live, trade]);
  await world.sql("delete from backtest_sessions where id = $1", [session!.id]);
  await world.db.exec("set session_replication_role = default");
});

test("a sleeping database says so at sign-in, and never sends you to Google", async ({ signIn, world, baseURL }) => {
  const page = await signIn("trader");
  const wake = world.sleep();
  try {
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByText("The database is asleep.")).toBeVisible();
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
    expect(page.url()).toBe(`${baseURL}/sign-in`);
    await expect(page.getByRole("link", { name: "your Supabase projects" })).toHaveAttribute("href", "https://supabase.com/dashboard/projects");
  } finally {
    wake();
    world.takeErrors();
  }
});

test("Trades says when the reasons typed on missed rules couldn't be read (Codex, #268)", async ({ signIn, world }) => {
  const page = await signIn("trader");
  const unread = page.getByText("The reasons you typed on missed rules couldn't be read.");
  for (const path of ["/trades", "/trades/day"]) {
    await failing(world, (r) => r.startsWith("GET trade_rule_results?select=trade_id,rule_id,reason"), async () => {
      await page.goto(path);
      await expect(unread).toBeVisible();
    });
    await page.reload();
    await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
    await expect(unread).toHaveCount(0);
  }
});
