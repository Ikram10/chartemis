"use client";

import type { RiskSettings } from "@chartemis/core";
import { LayoutTemplate } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { SummaryBalance } from "@/lib/settings/risk-summary";
import { cn } from "@/lib/utils";
import { Issues, NumberInput, SaveBar } from "./parts";
import { RiskSummary } from "./risk-summary";
import { useSettings } from "./store";

type ToggleKey = "maxRiskPct" | "discretionRiskPct" | "dailyStopPct" | "maxTradesPerDay" | "maxOpenRiskPct" | "drawdown";

/**
 * S4 · Settings → Risk preview (docs/design/premium-settings-risk-proposal.md). The same rules,
 * store, commits and validation as the legacy page; only the presentation changes: one row per
 * limit with its value and switch side by side, and the In money rail beside the form from 960px.
 * Rendered only through `useLabPremiumPreview()` in `RiskSettingsPage`.
 */
export function PremiumRiskForm({
  risk,
  set,
  toggle,
  field,
  nothingOn,
  balances,
  children,
}: {
  risk: RiskSettings;
  set: (patch: Partial<RiskSettings>, label: string) => void;
  toggle: (key: ToggleKey, name: string, inputId: string) => { on: boolean; onToggle: (next: boolean) => void };
  field: (f: string) => string[];
  nothingOn: boolean;
  balances: readonly SummaryBalance[] | null;
  children?: ReactNode;
}) {
  const template = useSettings((s) => s.template);
  const applyTemplate = useSettings((s) => s.applyTemplate);
  const pct = (n: number | null) => (n === null ? null : Math.abs(n));
  const dd = risk.drawdown;

  return (
    <div className="@container/pair" data-risk-preview="s4">
      <div
        data-risk-pair
        className="grid grid-cols-1 items-start gap-4 min-[960px]:@min-[624px]/pair:grid-cols-[minmax(18rem,40rem)_20rem] min-[960px]:@min-[624px]/pair:justify-center min-[960px]:@min-[984px]/pair:gap-6"
      >
        <div data-risk-form className="@container/risk flex min-w-0 flex-col gap-4">
          <SaveBar scope="risk" presentation="premium" hideTemplate={nothingOn} templateNote="Replaces your risk rules with the template's. You can undo it." />
          {nothingOn ? (
            <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="type-body text-muted-foreground">Your risk rules are off until you set them. Turn on the ones you trade by, or start from a template.</p>
              {template ? (
                <Button onClick={() => applyTemplate("risk")}>
                  <LayoutTemplate aria-hidden strokeWidth={1.5} /> Start from {template.label}
                </Button>
              ) : null}
            </div>
          ) : null}

          <Section id="risk-per-trade" title="Per trade">
            <Row id="max-risk" title="Risk per trade" description="Maximum share of the balance per trade" issues={field("risk.maxRiskPct")} {...toggle("maxRiskPct", "Risk per trade", "max-risk-input")}>
              <Field
                id="max-risk-input"
                label="Risk per trade, %"
                rowId="max-risk"
                value={risk.maxRiskPct}
                invalid={field("risk.maxRiskPct").length > 0}
                onCommit={(v) => set({ maxRiskPct: v }, `Risk per trade ${v}%.`)}
                suffix="%"
              />
            </Row>
            <Row
              id="discretion-risk"
              title="Discretionary trades"
              description="Maximum risk on a trade you flag as discretionary"
              issues={field("risk.discretionRiskPct")}
              {...toggle("discretionRiskPct", "Discretionary cap", "discretion-risk-input")}
            >
              <Field
                id="discretion-risk-input"
                label="Discretionary risk, %"
                rowId="discretion-risk"
                value={risk.discretionRiskPct}
                invalid={field("risk.discretionRiskPct").length > 0}
                onCommit={(v) => set({ discretionRiskPct: v }, `Discretionary cap ${v}%.`)}
                suffix="%"
              />
            </Row>
            <Row
              id="limit-only"
              title="Orders"
              description="Limit orders only"
              on={risk.orderType === "limit"}
              issues={[]}
              onToggle={(v) => set({ orderType: v ? "limit" : "any" }, v ? "Limit orders only on." : "Limit orders only off.")}
            />
            <Row
              id="stop-fixed"
              title="Stop"
              description="Set the stop with the order and never widen it"
              on={risk.stopNeverWidened}
              issues={[]}
              onToggle={(v) => set({ stopNeverWidened: v }, v ? "Stop never widened on." : "Stop never widened off.")}
            />
          </Section>

          <Section id="risk-per-day" title="Per day and open risk">
            <Row
              id="daily-stop"
              title="Daily stop"
              description="Stop trading for the day at this realised loss as a percentage of the day’s starting balance"
              issues={field("risk.dailyStopPct")}
              {...toggle("dailyStopPct", "Daily stop", "daily-stop-input")}
            >
              <Field
                id="daily-stop-input"
                label="Daily stop, % loss"
                rowId="daily-stop"
                value={pct(risk.dailyStopPct)}
                invalid={field("risk.dailyStopPct").length > 0}
                onCommit={(v) => set({ dailyStopPct: -Math.abs(v) }, `Daily stop −${Math.abs(v)}%.`)}
                suffix="%"
              />
            </Row>
            <Row id="trades-per-day" title="Trades per day" description="Maximum trades per day" issues={field("risk.maxTradesPerDay")} {...toggle("maxTradesPerDay", "Trades per day", "trades-per-day-input")}>
              <Field
                id="trades-per-day-input"
                label="Trades per day"
                rowId="trades-per-day"
                step={1}
                min={1}
                value={risk.maxTradesPerDay}
                invalid={field("risk.maxTradesPerDay").length > 0}
                onCommit={(v) => set({ maxTradesPerDay: v }, `At most ${v} trades a day.`)}
              />
            </Row>
            <Row id="open-risk" title="Open risk" description="Maximum risk across all open positions" issues={field("risk.maxOpenRiskPct")} {...toggle("maxOpenRiskPct", "Open risk", "open-risk-input")}>
              <Field
                id="open-risk-input"
                label="Open risk, %"
                rowId="open-risk"
                value={risk.maxOpenRiskPct}
                invalid={field("risk.maxOpenRiskPct").length > 0}
                onCommit={(v) => set({ maxOpenRiskPct: v }, `Open risk ${v}%.`)}
                suffix="%"
              />
            </Row>
          </Section>

          <Section id="risk-drawdown" title="Drawdown">
            <Row
              id="drawdown"
              title="Drawdown rule"
              description="Cut risk at this drawdown from the equity peak. Restore it when the required share of the deepest drawdown is recovered and the drawdown is below the trigger. A new equity peak starts it over."
              issues={field("risk.drawdown")}
              {...toggle("drawdown", "Drawdown rule", "drawdown-trigger-input")}
              below={
                <ul aria-label="Drawdown rule values" className="flex flex-col">
                  <SubField title="Drawdown that cuts risk" htmlFor="drawdown-trigger-input" issuesId="drawdown-trigger-issues" issues={field("risk.drawdown.trigger")}>
                    <Field
                      id="drawdown-trigger-input"
                      label="Drawdown that cuts risk, %"
                      describedBy="drawdown-desc drawdown-trigger-issues drawdown-issues"
                      value={dd ? Math.abs(dd.triggerPct) : null}
                      invalid={field("risk.drawdown.trigger").length > 0}
                      onCommit={(v) => dd && set({ drawdown: { ...dd, triggerPct: -Math.abs(v) } }, `Drawdown trigger −${Math.abs(v)}%.`)}
                      suffix="%"
                    />
                  </SubField>
                  <SubField title="Reduced risk" htmlFor="drawdown-reduced-input" issuesId="drawdown-reduced-issues" issues={field("risk.drawdown.reduced")}>
                    <Field
                      id="drawdown-reduced-input"
                      label="Reduced risk, %"
                      describedBy="drawdown-desc drawdown-reduced-issues drawdown-issues"
                      value={dd?.reducedRiskPct ?? null}
                      invalid={field("risk.drawdown.reduced").length > 0}
                      onCommit={(v) => dd && set({ drawdown: { ...dd, reducedRiskPct: v } }, `Reduced risk ${v}%.`)}
                      suffix="%"
                    />
                  </SubField>
                  <SubField title="Share of the drawdown to recover" htmlFor="drawdown-restore-input" issuesId="drawdown-restore-issues" issues={field("risk.drawdown.restore")}>
                    <Field
                      id="drawdown-restore-input"
                      label="Share of the drawdown to recover, %"
                      describedBy="drawdown-desc drawdown-restore-issues drawdown-issues"
                      step={5}
                      value={dd ? Math.round(dd.restoreFraction * 1000) / 10 : null}
                      invalid={field("risk.drawdown.restore").length > 0}
                      onCommit={(v) => dd && set({ drawdown: { ...dd, restoreFraction: v / 100 } }, `Restore after ${v}% recovered.`)}
                      suffix="%"
                    />
                  </SubField>
                </ul>
              }
            />
          </Section>
          {children}
        </div>
        <RiskSummary balances={balances} premium />
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col px-5 pt-4 pb-1">
      <h2 id={id} className="type-card-title pb-1">
        {title}
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

/**
 * One limit: its title and supporting text, its value and its switch. From a 480px form the
 * three sit on one line; below that the switch stays beside the title and the value drops under
 * it. One set of controls in every layout (grid areas, not a second copy).
 */
function Row({
  id,
  title,
  description,
  on,
  onToggle,
  issues,
  children,
  below,
}: {
  id: string;
  title: string;
  description: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  issues: readonly string[];
  /** The rule's value, if it has one. */
  children?: ReactNode;
  /** Values that sit under the row (the drawdown rule's three). */
  below?: ReactNode;
}) {
  const hasField = children !== undefined;
  return (
    <li data-risk-row={id} className="scroll-mt-36 border-b border-border py-3 last:border-b-0">
      <div
        className={cn(
          "grid min-h-[60px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4",
          hasField
            ? "gap-y-2 [grid-template-areas:'label_switch'_'field_field'] @min-[480px]/risk:grid-cols-[minmax(0,1fr)_auto_auto] @min-[480px]/risk:[grid-template-areas:'label_field_switch']"
            : "[grid-template-areas:'label_switch']",
        )}
      >
        <div className="flex min-w-0 flex-col gap-0.5 [grid-area:label]">
          <label htmlFor={`${id}-switch`} className={cn("type-body font-medium", on ? "text-foreground" : "text-muted-foreground")}>
            {title}
          </label>
          <p id={`${id}-desc`} className="type-label text-muted-foreground">
            {description}
          </p>
        </div>
        {hasField ? <div className="[grid-area:field] @min-[480px]/risk:justify-self-end">{children}</div> : null}
        <div className="flex size-11 items-center justify-end [grid-area:switch]">
          <Switch id={`${id}-switch`} checked={on} onCheckedChange={onToggle} aria-label={title} aria-describedby={`${id}-desc`} />
        </div>
      </div>
      <Issues id={`${id}-issues`} messages={issues} />
      {below ? <div className={cn("pt-1", !on && "text-muted-foreground")}>{below}</div> : null}
    </li>
  );
}

/** One of the drawdown rule's three values, with its own problems (by trigger, reduced and restore). */
function SubField({ title, htmlFor, issuesId, issues, children }: { title: string; htmlFor: string; issuesId: string; issues: readonly string[]; children: ReactNode }) {
  return (
    // From a 480px form the values line up with the field column above, left of the switch.
    <li className="flex flex-col gap-1 py-2 @min-[480px]/risk:pr-[60px] @min-[480px]/risk:pl-4">
      <div className="flex flex-col gap-2 @min-[480px]/risk:min-h-11 @min-[480px]/risk:flex-row @min-[480px]/risk:items-center @min-[480px]/risk:justify-between @min-[480px]/risk:gap-4">
        <label htmlFor={htmlFor} className="type-body">
          {title}
        </label>
        {children}
      </div>
      <Issues id={issuesId} messages={issues} />
    </li>
  );
}

/**
 * The 128px value box (field and unit together), right-aligned figures, 38px on a desktop and
 * 44px with 16px text on a phone or a coarse pointer. NumberInput's commit rules are unchanged.
 */
function Field({
  id,
  label,
  rowId,
  describedBy,
  value,
  invalid,
  onCommit,
  suffix,
  step,
  min,
}: {
  id: string;
  label: string;
  /** The row whose supporting text and problems describe this field. */
  rowId?: string;
  describedBy?: string;
  value: number | null;
  invalid: boolean;
  onCommit: (v: number) => void;
  suffix?: string;
  step?: number;
  min?: number;
}) {
  return (
    // Every value box is 128px with its unit, and counts keep the unit's room, so figures line up.
    <span className="inline-flex w-32 shrink-0 items-center gap-1">
      <NumberInput
        id={id}
        label={label}
        value={value}
        disabled={value === null}
        invalid={invalid}
        describedBy={describedBy ?? (rowId ? `${rowId}-desc ${rowId}-issues` : undefined)}
        onCommit={onCommit}
        suffix={suffix}
        step={step}
        min={min}
        wrapperClassName="min-w-0 flex-1"
        className="h-[38px] w-auto min-w-0 flex-1 max-sm:h-11 max-sm:text-base pointer-coarse:h-11 pointer-coarse:text-base"
      />
      {suffix ? null : (
        <span aria-hidden className="type-body invisible">
          %
        </span>
      )}
    </span>
  );
}
