"use client";

import { ArrowLeft, Target } from "lucide-react";
import Link from "next/link";
import { RuleBreakBadge, HARD_RULE_MISSED } from "@/components/flags";
import { isSmallSample, SampleSized } from "@/components/sample-size";
import { FixtureTagChip as TagChip } from "@/lab/fixture-tag-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { slugOf } from "@/lab/trade-page-data";
import { FIXTURE_SECTIONS, hardRuleFor } from "@/lab/fixture-review";
import type { FixtureTrade } from "@/lab/fixtures";
import { recapById, type GroupLine } from "@/lab/reports-data";

/** Why a trade is a rule break: its missed hard rule (automatic fail), else its failed sections. */
function breakReason(t: FixtureTrade): string {
  if (t.autoFail) return `${HARD_RULE_MISSED}: ${hardRuleFor(t.model, t.autoFail).text}`;
  const stars = t.failedStars.map((n) => FIXTURE_SECTIONS.find((s) => s.star === n)?.numeral ?? String(n));
  return stars.length ? `Star${stars.length > 1 ? "s" : ""} ${stars.join(", ")} failed` : "Rule break";
}
import { AmountText, Figure, pct, PlainText, ratio, SignedRText, signedR } from "./stat-parts";

function GroupTable({ title, lines, id }: { title: string; lines: readonly GroupLine[]; id: string }) {
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-3 p-5">
      <h2 id={id} className="type-card-title">
        {title}
      </h2>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">{title === "By model" ? "Model" : "Setup"}</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Win % · trades</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Average R</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((g) => {
            const small = isSmallSample(g.trades);
            return (
              <TableRow key={g.name} className="h-10">
                <TableCell>{g.name}</TableCell>
                <TableCell className="text-right">
                  <SampleSized trades={g.trades} className="justify-end">
                    <PlainText>{pct(g.winRatePct)}</PlainText>
                  </SampleSized>
                </TableCell>
                <TableCell className="text-right">
                  <SignedRText value={g.avgR} muted={small} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

/**
 * One recap (design-direction §2.8): computed from the trades, never written by AI. Sections:
 * headline figures; win rate and average R by model and by setup; rule breaks; recurring
 * mistakes; and "Fix this first", the costliest mistake (Ikram, 19 Nov 2026).
 */
export function RecapView({ id }: { id: string }) {
  const r = recapById(id)!;
  const small = isSmallSample(r.stats.trades);
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/lab/reports/recaps"
        className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> All recaps
      </Link>

      <section aria-labelledby="recap-title" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="recap-title" className="type-card-title">
              {r.kind === "weekly" ? "Weekly Recap" : "Monthly Recap"} · {r.label}
              {r.sample ? <span className="type-micro ml-2 rounded-sm bg-raised px-1.5 align-middle text-muted-foreground">Sample: month not finished</span> : null}
            </h2>
            <p className="type-label text-muted-foreground">
              Computed from your trades · {r.from}–{r.to} Nov 2026{r.sample ? " (month not finished)" : ""} · FTMO 100k · Challenge
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <p className="type-label text-muted-foreground">Net</p>
            <AmountText amount={r.stats.net} className="type-kpi-hero" />
          </div>
        </div>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
          <Figure label="Trades">
            <span className="tabular-nums">{r.stats.trades}</span>
          </Figure>
          <Figure label="Win %">
            <PlainText className={cn(small && "text-muted-foreground")}>{pct(r.stats.winRatePct)}</PlainText>
          </Figure>
          <Figure label="Profit factor (R)">
            <PlainText className={cn(small && "text-muted-foreground")}>{ratio(r.stats.profitFactor)}</PlainText>
          </Figure>
          <Figure label="Expectancy (R)" definition="Sum of net R ÷ closed trades with an R. Breakevens and all costs are included; a trade with no stop has no R and is left out.">
            <SignedRText value={r.stats.expectancyR} bySign muted={isSmallSample(r.stats.expectancyTrades)} />
            <span className="type-label ml-1 font-normal text-muted-foreground">of {r.stats.expectancyTrades}</span>
          </Figure>
          <Figure label="Discipline score" definition="Mean of the five rubric star pass rates over the reviewed trades.">
            <span className="tabular-nums">
              {r.discipline.score === null ? "—" : Math.round(r.discipline.score)}
              <span className="type-label ml-1 font-normal text-muted-foreground">of {r.discipline.reviewed} reviewed</span>
            </span>
          </Figure>
          <Figure label="Rule breaks">
            <span className="tabular-nums">{r.ruleBreaks.trades.length}</span>
          </Figure>
        </dl>
        {small ? <p className="type-label text-muted-foreground">Fewer than 10 trades: rates and averages are greyed.</p> : null}
      </section>

      <section aria-labelledby="fix-first" className="card-surface flex flex-col gap-2 p-5">
        <h2 id="fix-first" className="type-card-title inline-flex items-center gap-2">
          <Target aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" /> Fix this first
        </h2>
        {r.fixFirst.kind === "cost" ? (
          <div className="flex flex-col gap-1.5">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <TagChip category="mistakes" value={r.fixFirst.value} />
              <SampleSized trades={r.fixFirst.trades}>
                <PlainText className={cn("font-semibold", isSmallSample(r.fixFirst.trades) ? "text-muted-foreground" : "text-terracotta")}>{signedR(r.fixFirst.costR)}</PlainText>
              </SampleSized>
            </p>
            <p className="type-label text-muted-foreground">
              Cost against the period&rsquo;s reviewed trades with no mistake and no rule break: n = {r.fixFirst.trades} mistake {r.fixFirst.trades === 1 ? "trade" : "trades"}, baseline n = {r.fixFirst.cleanTrades} clean{" "}
              {r.fixFirst.cleanTrades === 1 ? "trade" : "trades"} averaging {signedR(r.fixFirst.cleanAvgR)}.
            </p>
          </div>
        ) : r.fixFirst.kind === "no-baseline" ? (
          <p className="type-label text-muted-foreground">No clean reviewed trades (no mistake, no rule break) this period, so mistake cost can&rsquo;t be measured.</p>
        ) : r.fixFirst.outperformed.length ? (
          <div className="flex flex-col gap-2">
            <p className="type-label text-muted-foreground">No mistake cost R in this period.</p>
            <ul className="flex flex-col gap-1.5">
              {r.fixFirst.outperformed.map((m) => (
                <li key={m.value} className="flex flex-wrap items-center gap-2">
                  <TagChip category="mistakes" value={m.value} />
                  <span className="type-label text-muted-foreground">Outperformed clean trades (n = {m.trades}). Execution is graded separately from outcome.</span>
                </li>
              ))}
            </ul>
            <p className="type-label text-muted-foreground">
              Baseline n = {r.fixFirst.cleanTrades} clean {r.fixFirst.cleanTrades === 1 ? "trade" : "trades"}
              {r.fixFirst.cleanAvgR === null ? "" : ` averaging ${signedR(r.fixFirst.cleanAvgR)}`}.
            </p>
          </div>
        ) : (
          <p className="type-label text-muted-foreground">No mistake cost R in this period.</p>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <GroupTable id="by-model" title="By model" lines={r.byModel} />
        <GroupTable id="by-setup" title="By setup" lines={r.bySetup} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="rule-breaks" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="rule-breaks" className="type-card-title">
            Rule breaks
          </h2>
          {r.ruleBreaks.trades.length ? (
            <>
              <ul className="flex flex-col gap-1.5">
                {r.ruleBreaks.trades.map((t) => (
                  <li key={t.slug} className="flex flex-col gap-1 text-sm">
                    <span className="flex items-center justify-between gap-3">
                      <Link href={`/lab/trade/${slugOf(t.fixture.day)}`} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                        {t.fixture.day} · {t.fixture.pair} {t.fixture.direction.toLowerCase()} · {t.fixture.model}
                      </Link>
                      <SignedRText value={t.fixture.r} />
                    </span>
                    <span className="flex flex-col items-start gap-1">
                      <RuleBreakBadge />
                      <span className="type-label line-clamp-2 text-muted-foreground" title={breakReason(t.fixture)}>
                        {breakReason(t.fixture)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              {r.ruleBreaks.trades.length > 1 ? (
                <p className="type-label text-muted-foreground">
                  Together <SignedRText value={r.ruleBreaks.netR} />
                </p>
              ) : null}
            </>
          ) : (
            <p className="type-label text-muted-foreground">No rule breaks.</p>
          )}
        </section>
        <section aria-labelledby="recurring" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="recurring" className="type-card-title">
            Recurring mistakes
          </h2>
          {r.recurringMistakes.length ? (
            <ul className="flex flex-wrap gap-2">
              {r.recurringMistakes.map((m) => (
                <li key={m.value} className="inline-flex items-center gap-1.5">
                  <TagChip category="mistakes" value={m.value} />
                  <span className="type-label text-muted-foreground">× {m.trades}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-label text-muted-foreground">No mistake appeared on more than one trade.</p>
          )}
        </section>
      </div>
    </div>
  );
}
