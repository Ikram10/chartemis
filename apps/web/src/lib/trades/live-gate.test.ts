import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * V1.2 P0-1 (Ikram, 6 Dec 2026): backtest trades are stored as `trade_type = "live"` on a backtest
 * account, so every read of trades, grades or fills must say how it keeps live and backtest apart.
 * This guard lists each file that reads them with its reason; a new reader fails here until it is
 * reviewed and added. The reasons:
 * - live selection: `loadSelection().selection`, which never holds a backtest account;
 * - journal accounts: `journalAccounts()`, active and not backtest (Q145, Q152);
 * - dataset scope: `scopeAccounts` / `inScope` (6C);
 * - ids from the dataset or the caller: trade ids already scoped upstream;
 * - one trade by id, or one account: the caller names it;
 * - backtest by design: the Backtesting pages and their actions.
 */
const REVIEWED: Record<string, string> = {
  "app/(app)/add-trade/page.tsx": "one session's latest open time (backtest by design)",
  "app/(app)/trades/[id]/edit/page.tsx": "one trade by id; a backtest trade is refused (editableReason)",
  "app/(app)/backtest/[session]/grade/[id]/page.tsx": "one trade by id (the session's own)",
  "lib/analytics/dataset.ts": "dataset scope",
  "lib/analytics/fills-read.ts": "ids from the dataset",
  "lib/backtest/actions.ts": "backtest by design",
  "lib/backtest/data.ts": "backtest by design",
  "lib/backtest/grading-actions.ts": "one trade by id, checked to be the session's own",
  "lib/backtest/live-compare.ts": "live side drops backtest account types",
  "lib/backtest/workbench.ts": "one account (the session's)",
  "lib/grading/count.ts": "ids from the caller (the live selection)",
  "lib/evidence/screenshot-counts.ts": "ids from the live dataset's evidence rows, rechecked live with no session",
  "lib/grading/data-flag.ts": "ids from the caller",
  "lib/grading/draft-actions.ts": "ids from this browser's own drafts; reads only whether each is open, never figures",
  "lib/grading/data.ts": "live selection, or one trade by id",
  "lib/trades/moved-stops.ts": "ids from loadStopTrades (the live selection); the count takes the caller's live account ids",
  "lib/grading/reviews.ts": "ids from the caller",
  "lib/imports/actions.ts": "one account (the import's)",
  "lib/insights/live.ts": "ids from the dataset",
  "lib/journal/data.ts": "journal accounts",
  "lib/models/figures.ts": "live selection",
  "lib/notebook/data.ts": "journal accounts for day figures; Trade Notes from the live selection (a written backtest trade note stays under All notes, decision 3)",
  "lib/onboarding/data.ts": "live accounts",
  "lib/reports/tools-live.ts": "ids from the dataset",
  "lib/review/evidence.ts": "up to three spotlight ids from JOURNAL_SCOPE, excluding session trades",
  "lib/trades/actions.ts": "one trade by id",
  "lib/trades/data.ts": "live selection or filtered JOURNAL_SCOPE ids rechecked against account and session",
  "lib/trades/history-read.ts": "accounts from the caller, each listed here",
  "lib/trades/ledger.ts": "accounts from the caller (live selection, less backtest)",
  "lib/trades/sizing.ts": "live accounts",
  "lib/trades/trade-page.ts": "one trade by id; Older / Newer by neighbourScope",
};

const SRC = fileURLToPath(new URL("../../", import.meta.url));
const READS = /\.from\(\s*["'](trades|trade_reviews|trade_legs)["']\s*\)|trades!inner|rpc\("history_|\bload(TradeHistory|BalanceTrades|FillHistory)\(/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "node_modules" || name === "lab" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

describe("every trade reader keeps live and backtest apart (V1.2 P0-1)", () => {
  const readers = sourceFiles(SRC)
    .filter((f) => READS.test(readFileSync(f, "utf8")))
    .map((f) => path.relative(SRC, f).split(path.sep).join("/"))
    .sort();

  it("each file that reads trades, grades or fills is reviewed, with its reason", () => {
    expect(readers.filter((f) => !(f in REVIEWED))).toEqual([]);
  });

  it("the reviewed list names no file that no longer reads them", () => {
    expect(Object.keys(REVIEWED).filter((f) => !readers.includes(f))).toEqual([]);
  });
});
