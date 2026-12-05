"use client";

import { type RiskSettings } from "@chartemis/core";
import { LayoutTemplate } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { SummaryBalance } from "@/lib/settings/risk-summary";
import { NumberInput, RuleRow, SaveBar } from "./parts";
import { RiskSummary } from "./risk-summary";
import { issueFor, useIssues, useSettings } from "./store";

const NO_TEMPLATE = "Start from a template to set this rule.";

/**
 * Risk (3R-ii-a): your risk rules, each a sentence you can turn off. Off means the app doesn't apply
 * it. A rule turned on starts from the template's value; nothing here holds a rule of its own.
 */
export function RiskSettingsPage({ balances = null, children }: { balances?: readonly SummaryBalance[] | null; children?: ReactNode } = {}) {
  const risk = useSettings((s) => s.settings.risk);
  const template = useSettings((s) => s.template);
  const change = useSettings((s) => s.change);
  const applyTemplate = useSettings((s) => s.applyTemplate);
  const { settings: issues } = useIssues();
  const t = template?.settings.risk ?? null;
  const set = (patch: Partial<RiskSettings>, label: string) => change("risk", (s) => ({ ...s, risk: { ...s.risk, ...patch } }), label);
  const pct = (n: number | null) => (n === null ? null : Math.abs(n));
  /** The switch for a numeric rule: on starts from the template's value; with none, it can't start. */
  const toggle = <K extends "maxRiskPct" | "discretionRiskPct" | "dailyStopPct" | "maxTradesPerDay" | "maxOpenRiskPct" | "drawdown">(key: K, name: string) => ({
    on: risk[key] !== null,
    disabled: !t || t[key] === null,
    hint: risk[key] === null && (!t || t[key] === null) ? NO_TEMPLATE : undefined,
    onToggle: (next: boolean) => set({ [key]: next ? t?.[key] : null } as Partial<RiskSettings>, `${name} ${next ? "on" : "off"}.`),
  });
  const nothingOn = Object.values(risk).every((v) => v === null || v === "any" || v === false);
  const dd = risk.drawdown;
  const field = (f: string) => issueFor(issues, f);

  return (
    // V1.1 P1-2: the form at a readable width, with what it means in money beside it from `xl`.
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,40rem)_20rem] xl:justify-center xl:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
      <SaveBar scope="risk" templateNote="Replaces your risk rules with the template's. You can undo it." />
      {nothingOn ? (
        <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="type-body text-muted-foreground">Your risk rules are off until you set them. Turn on the ones you trade by, or start from a template.</p>
          {template ? (
            <Button onClick={() => applyTemplate("risk")}>
              <LayoutTemplate aria-hidden strokeWidth={1.5} /> Start from {template.label}
            </Button>
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="risk-per-trade" className="card-surface flex flex-col px-5 pt-3 pb-1">
        <h2 id="risk-per-trade" className="type-card-title pb-1">
          Per trade
        </h2>
        <ul>
          <RuleRow id="max-risk" title="Risk per trade" issues={field("risk.maxRiskPct")} {...toggle("maxRiskPct", "Risk per trade")}>
            Risk at most
            <NumberInput
              label="Risk per trade, %"
              value={risk.maxRiskPct}
              disabled={risk.maxRiskPct === null}
              invalid={field("risk.maxRiskPct").length > 0}
              describedBy="max-risk-issues"
              onCommit={(v) => set({ maxRiskPct: v }, `Risk per trade ${v}%.`)}
              suffix="%"
            />
            of the balance on each trade.
          </RuleRow>
          <RuleRow id="discretion-risk" title="Discretionary trades" issues={field("risk.discretionRiskPct")} {...toggle("discretionRiskPct", "Discretionary cap")}>
            Risk at most
            <NumberInput
              label="Discretionary risk, %"
              value={risk.discretionRiskPct}
              disabled={risk.discretionRiskPct === null}
              invalid={field("risk.discretionRiskPct").length > 0}
              describedBy="discretion-risk-issues"
              onCommit={(v) => set({ discretionRiskPct: v }, `Discretionary cap ${v}%.`)}
              suffix="%"
            />
            on a trade you flag as discretionary.
          </RuleRow>
          <RuleRow id="limit-only" title="Orders" on={risk.orderType === "limit"} issues={[]} onToggle={(v) => set({ orderType: v ? "limit" : "any" }, v ? "Limit orders only on." : "Limit orders only off.")}>
            Limit orders only: no market orders chasing price.
          </RuleRow>
          <RuleRow id="stop-fixed" title="Stop" on={risk.stopNeverWidened} issues={[]} onToggle={(v) => set({ stopNeverWidened: v }, v ? "Stop never widened on." : "Stop never widened off.")}>
            The stop is set with the order and never widened.
          </RuleRow>
        </ul>
      </section>

      <section aria-labelledby="risk-per-day" className="card-surface flex flex-col px-5 pt-3 pb-1">
        <h2 id="risk-per-day" className="type-card-title pb-1">
          Per day and open risk
        </h2>
        <ul>
          <RuleRow id="daily-stop" title="Daily stop" issues={field("risk.dailyStopPct")} {...toggle("dailyStopPct", "Daily stop")}>
            Stop trading for the day at a realised loss of
            <NumberInput
              label="Daily stop, % loss"
              value={pct(risk.dailyStopPct)}
              disabled={risk.dailyStopPct === null}
              invalid={field("risk.dailyStopPct").length > 0}
              describedBy="daily-stop-issues"
              onCommit={(v) => set({ dailyStopPct: -Math.abs(v) }, `Daily stop −${Math.abs(v)}%.`)}
              suffix="%"
            />
            of the day&apos;s starting balance.
          </RuleRow>
          <RuleRow id="trades-per-day" title="Trades per day" issues={field("risk.maxTradesPerDay")} {...toggle("maxTradesPerDay", "Trades per day")}>
            Take at most
            <NumberInput
              label="Trades per day"
              step={1}
              min={1}
              value={risk.maxTradesPerDay}
              disabled={risk.maxTradesPerDay === null}
              invalid={field("risk.maxTradesPerDay").length > 0}
              describedBy="trades-per-day-issues"
              onCommit={(v) => set({ maxTradesPerDay: v }, `At most ${v} trades a day.`)}
            />
            trades a day.
          </RuleRow>
          <RuleRow id="open-risk" title="Open risk" issues={field("risk.maxOpenRiskPct")} {...toggle("maxOpenRiskPct", "Open risk")}>
            Keep the risk of all open positions together at most
            <NumberInput
              label="Open risk, %"
              value={risk.maxOpenRiskPct}
              disabled={risk.maxOpenRiskPct === null}
              invalid={field("risk.maxOpenRiskPct").length > 0}
              describedBy="open-risk-issues"
              onCommit={(v) => set({ maxOpenRiskPct: v }, `Open risk ${v}%.`)}
              suffix="%."
            />
          </RuleRow>
        </ul>
      </section>

      <section aria-labelledby="risk-drawdown" className="card-surface flex flex-col px-5 pt-3 pb-1">
        <h2 id="risk-drawdown" className="type-card-title pb-1">
          Drawdown
        </h2>
        <ul>
          <RuleRow
            id="drawdown"
            title="Drawdown rule"
            issues={[...field("risk.drawdown"), ...field("risk.drawdown.trigger"), ...field("risk.drawdown.reduced"), ...field("risk.drawdown.restore")]}
            {...toggle("drawdown", "Drawdown rule")}
          >
            <span className="flex w-full flex-wrap items-center gap-x-1.5 gap-y-1">
              At a drawdown of
              <NumberInput
                label="Drawdown that cuts risk, %"
                value={dd ? Math.abs(dd.triggerPct) : null}
                disabled={!dd}
                invalid={field("risk.drawdown.trigger").length > 0}
                describedBy="drawdown-issues"
                onCommit={(v) => dd && set({ drawdown: { ...dd, triggerPct: -Math.abs(v) } }, `Drawdown trigger −${Math.abs(v)}%.`)}
                suffix="%"
              />
              or more from the equity peak, risk
              <NumberInput
                label="Reduced risk, %"
                value={dd?.reducedRiskPct ?? null}
                disabled={!dd}
                invalid={field("risk.drawdown.reduced").length > 0}
                describedBy="drawdown-issues"
                onCommit={(v) => dd && set({ drawdown: { ...dd, reducedRiskPct: v } }, `Reduced risk ${v}%.`)}
                suffix="%"
              />
              per trade.
            </span>
            <span className="flex w-full flex-wrap items-center gap-x-1.5 gap-y-1">
              Back to your risk per trade once
              <NumberInput
                label="Share of the drawdown to recover, %"
                step={5}
                value={dd ? Math.round(dd.restoreFraction * 1000) / 10 : null}
                disabled={!dd}
                invalid={field("risk.drawdown.restore").length > 0}
                describedBy="drawdown-issues"
                onCommit={(v) => dd && set({ drawdown: { ...dd, restoreFraction: v / 100 } }, `Restore after ${v}% recovered.`)}
                suffix="%"
              />
              of the deepest drawdown is recovered and the drawdown is less than {dd ? `${Math.abs(dd.triggerPct)}%` : "the trigger"}. A new equity peak starts it over.
            </span>
          </RuleRow>
        </ul>
      </section>
      {children}
      </div>
      <RiskSummary balances={balances} />
    </div>
  );
}
