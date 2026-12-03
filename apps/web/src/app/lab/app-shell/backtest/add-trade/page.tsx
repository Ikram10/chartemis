import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AddTrade } from "@/components/entry/add-trade";
import { EMPTY_FORM } from "@/components/entry/entry-context";
import { AppShell } from "@/components/shell/app-shell";
import { LAB_ENTRY_CONTEXT } from "@/lab/trade-entry";

/** Add trade on a backtest account (6B-i, Q181): the Session field, and the model set by the session. Nothing is saved. */
const CONTEXT = {
  ...LAB_ENTRY_CONTEXT,
  accounts: [
    { id: "ftmo", label: "FTMO 100k · Challenge", currency: "USD" },
    { id: "bt", label: "Backtest · SLQ", currency: "USD", backtest: true },
  ],
  sessions: [
    { id: "mar", label: "SLQ London · Mar 2026", accountId: "bt", modelId: "SLQ", pair: "EUR/USD", costLabel: "$5 per lot", costPerLot: 5 },
    { id: "jan", label: "SLQ London · Jan 2026", accountId: "bt", modelId: "SLQ" },
  ],
  allowDiscretionary: true,
  newSessionHref: "/lab/app-shell/backtest/new",
  backHref: "/lab/app-shell/backtest/mar",
};

export default function LabBacktestAddTrade() {
  return (
    <AppShell active={null} now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <h1 className="type-page-title">Add trade</h1>
        <AddTrade initial={{ ...EMPTY_FORM, accountId: "bt", backtestSessionId: "mar", model: "SLQ", pair: "EUR/USD" }} context={CONTEXT} note="Times in UK time (Europe/London). Forex only." />
      </div>
    </AppShell>
  );
}
