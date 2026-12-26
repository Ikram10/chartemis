"use client";

import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { isSmallRuleSample, isSmallSample, LowSamplePill, RULE_SAMPLE_NOTE, SampleSized } from "@/components/sample-size";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { shownSign } from "@/lib/format";
import { CostButton } from "@/components/evidence/cost-button";
import type { ModelReportLine, RuleReportLine } from "@/lib/reports/models";
import { cn } from "@/lib/utils";
import { AmountText, pct, PlainText, ratio, signedR, SignedRText } from "./stat-parts";

const RETIRED = "No longer in the model";
const noLosses = (pf: number | null, losses: number) => (pf === null ? (losses === 0 ? "— no losses" : "—") : ratio(pf));

/**
 * A rule's cost in R against the trades that kept it (feature-parity "Rule cost"), decided on the
 * value as shown: below zero it cost R; at or above zero it is no cost, marked in the table (`NoCostMark`). Both groups must clear the sample threshold.
 */
function RuleCost({ rule, className, inline = false }: { rule: RuleReportLine; className?: string; /** The counts beside the cost from `sm`, so a table row stays one line. */ inline?: boolean }) {
  const sign = rule.costR === null ? null : shownSign(rule.costR);
  const small = rule.costR !== null && isSmallRuleSample(rule);
  return (
    <span className={cn("inline-flex flex-col gap-0.5 tabular-nums", inline && "sm:flex-row sm:items-baseline sm:gap-2")}>
      <span className={cn(sign === -1 && !small ? "text-terracotta" : "text-muted-foreground", className)}>
        {rule.costR === null ? "—" : signedR(rule.costR)}
        {small ? <span className="sr-only"> (low sample)</span> : null}
      </span>
      <span className="type-label text-muted-foreground">
        {/* Two short lines on a phone, never a count cut from its word. */}
        {rule.kept} kept <span className="max-sm:hidden">· </span>
        <span className="max-sm:block">{rule.missed} missed</span>
      </span>
    </span>
  );
}

/**
 * The mark on a cost that isn't one: trades that missed the rule did as well or better, which is luck,
 * not a gain (Q44, Q77). A quiet (i) in a fixed slot, so the figures stay aligned down the column
 * and its tap area (44px on a touch screen) stays clear of the cost button beside it.
 */
function NoCostMark({ rule }: { rule: RuleReportLine }) {
  const sign = rule.costR === null ? null : shownSign(rule.costR);
  return (
    <span className="inline-flex w-7 shrink-0 pointer-coarse:w-9 justify-end">
      {sign !== null && sign >= 0 ? (
        <InfoTip label={`${sign > 0 ? "Outperformed when missed" : "Same as when kept"}: ${rule.text}`} text={sign > 0 ? "Outperformed when missed. That is luck, not an edge." : "Same as when kept."} inPage={false} />
      ) : null}
    </span>
  );
}

function RuleRow({ r }: { r: RuleReportLine }) {
  const lowSample = isSmallSample(r.applied);
  return (
    <TableRow className="h-10">
      <TableCell className={cn("max-w-md whitespace-normal max-sm:min-w-28", r.retired && "text-muted-foreground")}>
        {r.text}
        {r.kind === "hard" ? <span className="type-micro ml-2 whitespace-nowrap rounded-sm bg-raised px-1.5 text-muted-foreground">Hard rule</span> : null}
      </TableCell>
      <TableCell className={cn("text-right tabular-nums", lowSample && "text-muted-foreground")}>
        {pct(r.followRatePct)} <span className="type-label text-muted-foreground max-sm:block">{r.kept} of {r.applied}</span>
      </TableCell>
      <TableCell className="text-right">
        <span className="inline-flex items-center justify-end">
          {r.costR === null ? (
            <RuleCost rule={r} inline />
          ) : (
            <CostButton target={{ kind: "rule", id: r.id }} name={r.text}>
              <RuleCost rule={r} inline />
            </CostButton>
          )}
          <NoCostMark rule={r} />
        </span>
      </TableCell>
      <TableCell className="text-right">
        {/* No trade kept the rule: there is nothing to sum, which is not "no R" (non-negotiable 2). */}
        {r.kept === 0 ? <span className="text-muted-foreground">— none kept</span> : <SignedRText value={r.keptNetR} muted={lowSample} />}
      </TableCell>
      <TableCell className={cn("text-right tabular-nums", lowSample && "text-muted-foreground")}>{r.kept === 0 ? "—" : pct(r.keptWinRatePct)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", lowSample && "text-muted-foreground")}>{r.kept === 0 ? "—" : ratio(r.keptProfitFactor)}</TableCell>
    </TableRow>
  );
}

/** Worst cost first; a rule with no cost last. */
const byCost = (a: RuleReportLine, b: RuleReportLine) => (a.costR ?? Number.POSITIVE_INFINITY) - (b.costR ?? Number.POSITIVE_INFINITY);

function ModelCard({ m, rulesOnly = false }: { m: ModelReportLine; rulesOnly?: boolean }) {
  const small = isSmallSample(m.withR);
  // Rules missed at least once lead; rules kept on every graded trade fold away (ui-reviewer, 30 Nov).
  const missed = m.rules.filter((r) => r.missed > 0);
  const alwaysKept = m.rules.filter((r) => r.missed === 0);
  const groups = [...new Set(missed.map((r) => (r.retired ? RETIRED : r.group)))];
  const head = (
    <TableHeader>
      <TableRow>
        <TableHead className="type-micro text-muted-foreground">Rule</TableHead>
        <TableHead className="type-micro text-right text-muted-foreground">Followed</TableHead>
        <TableHead className="type-micro pr-9 text-right pointer-coarse:pr-11 text-muted-foreground">Rule cost</TableHead>
        <TableHead className="type-micro text-right text-muted-foreground">Net when kept</TableHead>
        <TableHead className="type-micro text-right text-muted-foreground">Win rate when kept</TableHead>
        <TableHead className="type-micro text-right text-muted-foreground">Profit factor when kept</TableHead>
      </TableRow>
    </TableHeader>
  );
  return (
    <section aria-labelledby={`model-${m.id}`} className="card-surface flex min-w-0 flex-col gap-4 p-5">
      {rulesOnly ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`model-${m.id}`} className="type-card-title">
              {`${m.name} · rules`}
            </h2>
            <InfoTip label={`About ${m.name} rule figures`} text={`Kept and missed counts use trades with R when graded. ${RULE_SAMPLE_NOTE}`} />
          </div>
        </div>
      ) : (
      <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id={`model-${m.id}`} className="type-card-title">
              {m.name}
            </h2>
            <SampleSized trades={m.trades}>
              <AmountText amount={m.net} className="type-kpi" muted={small} />
            </SampleSized>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">W / BE / L</dt>
              <dd className="text-sm font-semibold tabular-nums">
                {m.wins} / {m.breakevens} / {m.losses}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">Win rate</dt>
              <dd className={cn("text-sm font-semibold", small && "text-muted-foreground")}>
                <PlainText>{pct(m.winRatePct)}</PlainText>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">Profit factor</dt>
              <dd className={cn("text-sm font-semibold", small && "text-muted-foreground")}>
                <PlainText>{noLosses(m.profitFactor, m.losses)}</PlainText>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">Expectancy</dt>
              <dd className="text-sm font-semibold">
                <SignedRText value={m.expectancyR} bySign muted={small} />
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">Discipline</dt>
              <dd className="text-sm font-semibold">
                {m.discipline === null ? "—" : <PlainText className={cn(isSmallSample(m.graded) && "text-muted-foreground")}>{pct(m.discipline)}</PlainText>}
                <span className="type-label ml-1 font-normal text-muted-foreground">of {m.graded} graded</span>
              </dd>
            </div>
          </dl>
        </div>
      )}
      {m.rules.length ? (
        <div className={cn("flex flex-col gap-3", !rulesOnly && "max-w-[1280px]")}>
          {missed.length ? (
            <Table className="text-[13px]" scrollLabel={`${m.name}: rules missed`}>
              {head}
              {groups.map((g) => (
                <TableBody key={g}>
                  <TableRow>
                    <TableCell colSpan={6} className="type-micro pt-4 text-muted-foreground">
                      {g}
                    </TableCell>
                  </TableRow>
                  {missed
                    .filter((r) => (r.retired ? RETIRED : r.group) === g)
                    .sort(byCost)
                    .map((r) => (
                      <RuleRow key={r.id} r={r} />
                    ))}
                </TableBody>
              ))}
            </Table>
          ) : (
            <p className="type-label text-muted-foreground">Every rule was kept on every graded trade.</p>
          )}
          {alwaysKept.length ? (
            <details>
              <summary className="type-label cursor-pointer rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                Kept on every graded trade ({alwaysKept.length} {alwaysKept.length === 1 ? "rule" : "rules"})
              </summary>
              <Table className="mt-2 text-[13px]" scrollLabel={`${m.name}: rules always kept`}>
                {head}
                <TableBody>
                  {alwaysKept.map((r) => (
                    <RuleRow key={r.id} r={r} />
                  ))}
                </TableBody>
              </Table>
            </details>
          ) : null}
        </div>
      ) : (
        <p className="type-label text-muted-foreground">No graded trades yet: rule figures appear once trades are graded.</p>
      )}
    </section>
  );
}

/** One model's rules only (follow rate, cost, net when kept), for a page that shows the model's figures itself (the backtest Stats tab, 6C). */
export function ModelRules({ m }: { m: ModelReportLine }) {
  return <ModelCard m={m} rulesOnly />;
}

function Headline({ label, name, children, hero = false }: { label: string; name: string | null; children?: ReactNode; hero?: boolean }) {
  return (
    <section aria-label={label} className="card-surface flex min-w-0 flex-col gap-2 p-5">
      <p className="type-label text-muted-foreground">{label}</p>
      {name ? <p className={cn(hero ? "text-base" : "text-sm", "font-semibold")}>{name}</p> : <p className="type-label text-muted-foreground">None in this range</p>}
      {children}
    </section>
  );
}

/**
 * Reports ▾ → Models and rules (Phase 5C): the costliest rule leads, then each model's figures over
 * its rule-following trades and its rules missed at least once, worst cost first, from the stored grades.
 */
export function ModelsReport({ models }: { models: readonly ModelReportLine[] }) {
  if (!models.length)
    return (
      <div className="card-surface flex flex-col items-center gap-3 px-6 py-16 text-center">
        <p className="type-card-title">No model trades in this range</p>
        <p className="type-label text-muted-foreground">Trades logged against a model, and their grades, show here.</p>
      </div>
    );
  const rules = models.flatMap((m) => m.rules.map((r) => ({ ...r, model: m.name })));
  const costly = rules.filter((r) => r.costR !== null && shownSign(r.costR) < 0).sort((a, b) => a.costR! - b.costR!)[0];
  const mostMissed = [...rules].sort((a, b) => b.missed - a.missed)[0];
  const best = models.filter((m) => m.expectancyR !== null).sort((a, b) => b.expectancyR! - a.expectancyR!)[0];
  const hasLowSample =
    models.some((m) => isSmallSample(m.trades) || isSmallSample(m.graded)) ||
    rules.some((r) => isSmallSample(r.applied) || (r.costR !== null && isSmallRuleSample(r))) ||
    (best ? isSmallSample(best.withR) : false);
  return (
    <div className="flex flex-col gap-6">
      {hasLowSample ? (
        <div className="flex flex-wrap items-center gap-2">
          <LowSamplePill text="Figures from fewer than 10 trades are greyed." />
          <span className="type-label text-muted-foreground">{RULE_SAMPLE_NOTE}</span>
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Headline label="Costliest rule" name={costly ? costly.text : null} hero>
          {costly ? (
            <>
              <RuleCost rule={costly} className="type-kpi-hero" />
              <span className="type-label text-muted-foreground">{costly.model}</span>
            </>
          ) : null}
        </Headline>
        <Headline label="Most missed" name={mostMissed && mostMissed.missed > 0 ? mostMissed.text : null}>
          {mostMissed && mostMissed.missed > 0 ? (
            <span className="type-label text-muted-foreground tabular-nums">
              Missed {mostMissed.missed} of {mostMissed.applied} · {mostMissed.model}
            </span>
          ) : null}
        </Headline>
        <Headline label="Best expectancy" name={best ? best.name : null}>
          {best ? (
            <SampleSized trades={best.withR}>
              <SignedRText value={best.expectancyR} bySign muted={isSmallSample(best.withR)} className="text-base font-semibold" />
            </SampleSized>
          ) : null}
        </Headline>
        <Headline label="Rules kept every time" name={`${rules.filter((r) => r.missed === 0).length} of ${rules.length}`}>
          <span className="type-label text-muted-foreground">across your models, as graded</span>
        </Headline>
      </div>
      <p className="type-label text-muted-foreground">
        Discretionary trades are left out of a model&rsquo;s figures. Kept and missed counts use trades with R when graded. Execution is graded separately from outcome.
      </p>
      <div className="grid gap-6 3xl:grid-cols-2">
        {models.map((m) => (
          <ModelCard key={m.id} m={m} />
        ))}
      </div>
    </div>
  );
}
