import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AddTrade } from "@/components/entry/add-trade";
import type { EntryContext } from "@/components/entry/entry-context";
import { AppShell } from "@/components/shell/app-shell";
import { FORM_19_NOV, LAB_ENTRY_CONTEXT } from "@/lab/trade-entry";

/**
 * Add trade on a GBP backtest account (V1.2 P0-3, P0-4): "SLQ London · Jun 2026" sets no cost per unit and a rate
 * of 1 USD = 0.79 GBP, so EUR/USD (valued and costed in USD) is priced in £ and "Apply the instrument's
 * costs" converts its $3.50 per unit. Money reads £ throughout. Nothing is saved.
 */
const CONTEXT: EntryContext = {
  ...LAB_ENTRY_CONTEXT,
  accounts: [{ id: "bt", label: "Backtest · GBP", currency: "GBP", backtest: true }],
  sessions: [{ id: "jun", label: "SLQ London · Jun 2026", accountId: "bt", modelId: "SLQ", pair: "EUR/USD", costLabel: null, costPerLot: null, rates: { USD: 0.79 }, range: { from: "2026-06-01", to: "2026-06-19" } }],
  instruments: LAB_ENTRY_CONTEXT.instruments.map((i) => (i.id === "EUR/USD" ? { ...i, costs: { commissionPerUnit: 3.5, feePerTrade: null, notionalPct: null } } : i)),
  defaultCurrency: "GBP",
  allowDiscretionary: true,
  newSessionHref: "/lab/app-shell/backtest/new",
  backHref: "/lab/app-shell/backtest",
};

export default function LabBacktestAddTradeGbp() {
  return (
    <AppShell active={null} now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <h1 className="type-page-title">Add trade</h1>
        <AddTrade initial={{ ...FORM_19_NOV, fills: FORM_19_NOV.fills.map((f) => ({ ...f, time: f.time.replace("2026-11-19", "2026-06-03") })), accountId: "bt", backtestSessionId: "jun", model: "SLQ" }} context={CONTEXT} note="Times in UK time (Europe/London)." />
      </div>
    </AppShell>
  );
}
