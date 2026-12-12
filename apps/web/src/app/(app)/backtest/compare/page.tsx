import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { BacktestCompare } from "@/components/backtest/backtest-lab";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { compareView } from "@/lib/backtest/compare";
import { loadBacktest } from "@/lib/backtest/data";
import { loadLiveCompare } from "@/lib/backtest/live-compare";
import { parseCopies } from "@/lib/backtest/live-scope";
import { parseSelection } from "@/lib/accounts/selection";

export const metadata: Metadata = { title: "Live vs Backtest · Backtesting" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * Live vs Backtest (6C-ii-b): a model's backtest rule set against its live trades, by trade number, with
 * adherence drift per rule and friction on the backtest side. The model, sides, friction, live accounts
 * and copies are in the URL (`?model=&cohort=&live=&friction=&accounts=&copies=`), so the comparison
 * streams in behind a placeholder.
 */
async function Body({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const data = await loadBacktest("/backtest/compare");
  // The live side only for models with a graded backtest trade: the others can't be compared.
  const modelIds = [...new Set(data.trades.flatMap((t) => (t.session && t.snapshot && !t.snapshot.discretionary ? [t.snapshot.model.id] : [])))];
  const live = await loadLiveCompare(modelIds, parseSelection(one("accounts")), parseCopies(one("copies")));
  const view = compareView(
    { backtest: data.trades, live: live.trades, models: data.models, presentHashes: data.presentHashes, presentRuleIds: data.presentRuleIds, timeZone: data.timeZone },
    { model: one("model"), cohort: one("cohort"), live: one("live"), friction: one("friction") },
  );
  const notes = [
    data.capped ? "Your newest 5,000 backtest trades are read; older ones aren't compared." : null,
    !data.gradesRead ? "Your backtest grades couldn't be read just now, so no rule set can be shown. Reload to try again." : null,
    !live.read ? "Your live trades couldn't be read just now, so the live side is empty. Reload to try again." : null,
    live.capped
      ? `Your newest 5,000 live trades on these models are read, counting each execution; older ones aren't compared${live.copies === "once" ? ", so fewer than 5,000 decisions are shown" : ""}.`
      : null,
    live.staleLink ? "None of the accounts in this link are your live accounts, so every active live account is shown." : null,
  ].filter((n): n is string => n !== null);
  return (
    <>
      {notes.map((n) => (
        <p key={n} className="type-label text-warn" role="status">
          {n}
        </p>
      ))}
      {view.modelId ? (
        <>
          <p className="type-label text-muted-foreground">{liveSideLine(live)}</p>
          <BacktestCompare view={view} liveAccounts={{ choices: live.choices, value: live.value, copies: live.copies, copiesFound: live.copiesFound }} />
        </>
      ) : !data.gradesRead ? null : (
        <EmptyState
          title="Grade a backtest trade first"
          description="Compare sets a model's backtest trades beside its live ones, rule set by rule set. It needs at least one graded backtest trade in a session."
          action={
            <Link href={"/backtest" as Route} className={buttonVariants()}>
              Go to your sessions
            </Link>
          }
        />
      )}
    </>
  );
}

/** "Live side: your 3 active live accounts, …" or the picked account or group, and how copies count. */
function liveSideLine(live: { read: boolean; accounts: number; value: "all" | readonly string[]; choices: readonly { id: string; name: string }[]; copies: "each" | "once"; copiesFound: number }): string {
  if (live.read && live.accounts === 0) return "Live side: no active live accounts.";
  const who =
    live.value === "all"
      ? `your ${live.accounts === 1 ? "active live account" : `${live.accounts} active live accounts`}`
      : live.value.length === 1
        ? (live.choices.find((a) => a.id === live.value[0])?.name ?? "1 account")
        : `${live.value.length} accounts you picked`;
  const copies = live.copiesFound
    ? live.copies === "once"
      ? ` ${live.copiesFound} copied ${live.copiesFound === 1 ? "trade is" : "trades are"} counted once with the first.`
      : ` ${live.copiesFound} ${live.copiesFound === 1 ? "trade looks" : "trades look"} copied from another account.`
    : "";
  return `Live side: ${who}, whatever the header selects. Discretionary trades are left out.${copies}`;
}

export default function CompareRoute({ searchParams }: { searchParams: Search }) {
  return (
    <BacktestFrame title="Live vs Backtest" active="session">
      <Suspense fallback={<div aria-busy className="card-surface h-[480px]"><span className="sr-only">Loading the comparison</span></div>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </BacktestFrame>
  );
}
