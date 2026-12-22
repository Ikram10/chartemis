"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";
import { riskSummaryLines, tradesPerDayText, type SummaryBalance } from "@/lib/settings/risk-summary";
import { useSettings } from "./store";

/** The balance used when you have no account yet: an example, labelled as one. */
const EXAMPLE: SummaryBalance = { id: "example", name: "An example 100,000 balance", symbol: "$", balance: 100_000 };

/**
 * The Risk page's summary rail (V1.1 P1-2): what your rules mean in money on an account's balance
 * now, updated as you type. Sticky beside the form from `xl`; under it below that.
 */
export function RiskSummary({ balances, premium = false }: { balances: readonly SummaryBalance[] | null; /** S4 preview: beside the form from 960px, sticky only when it fits. */ premium?: boolean }) {
  const risk = useSettings((s) => s.settings.risk);
  const list = balances && balances.length ? balances : [EXAMPLE];
  const [pick, setPick] = useState(list[0]!.id);
  const account = list.find((b) => b.id === pick) ?? list[0]!;
  const lines = riskSummaryLines(risk, account.balance);
  const perDay = tradesPerDayText(risk);
  // Privacy hides money and balances everywhere (Q49), here too.
  const hidden = useViewMode((s) => s.mode === "privacy");
  const money = (n: number) => (hidden ? MASK : formatMoney(n, account.symbol, { signed: false }));

  return (
    <aside
      aria-labelledby="risk-summary-title"
      data-risk-rail={premium ? "" : undefined}
      className={cn(
        "card-surface flex flex-col gap-3 p-5",
        premium ? "[@media(min-width:960px)_and_(min-height:720px)]:sticky [@media(min-width:960px)_and_(min-height:720px)]:top-4" : "xl:sticky xl:top-4",
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 id="risk-summary-title" className="type-card-title">
          In money
        </h2>
        {list.length > 1 ? (
          <label className="type-label flex flex-col gap-1 text-muted-foreground">
            On
            <select value={account.id} onChange={(e) => setPick(e.target.value)} className={cn(
                "type-body rounded-md border border-input bg-surface px-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
                premium ? "h-[38px] max-sm:h-11 max-sm:text-base pointer-coarse:h-11 pointer-coarse:text-base" : "h-8",
              )}
            >
              {list.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="type-label text-muted-foreground">{account === EXAMPLE ? account.name : `On ${account.name}`}</p>
        )}
        <p className="type-label text-muted-foreground">
          Balance <span className="tabular-nums text-foreground">{money(account.balance)}</span>
        </p>
      </div>
      {lines.length === 0 && !perDay ? (
        <p className="type-body text-muted-foreground">Turn a rule on to see it in money.</p>
      ) : (
        <dl className="flex flex-col divide-y divide-border">
          {lines.map((l) => (
            <div key={l.label} className="flex items-baseline justify-between gap-3 py-2">
              <dt className="flex flex-col">
                <span className="type-body">{l.label}</span>
                <span className="type-label text-muted-foreground">{l.basis}</span>
              </dt>
              <dd className="type-body font-semibold tabular-nums">{money(l.money)}</dd>
            </div>
          ))}
          {perDay ? (
            <div className="py-2">
              <dt className="type-body">{perDay}</dt>
            </div>
          ) : null}
        </dl>
      )}
    </aside>
  );
}
